// SPDX-License-Identifier: GPL-3.0-or-later

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

const UPOWER = 'org.freedesktop.UPower';
const ROOT = '/org/freedesktop/UPower';
const DEVICE = UPOWER + '.Device';
const PROPS = 'org.freedesktop.DBus.Properties';
const LINE = ROOT + '/devices/line_power_';

// DisplayDevice can alternate between discharging and pending-charge even
// with the cable out. Use the adapter's Online property whenever available.
export class PowerFeedback {
    constructor(controller, bus = Gio.DBus.system) {
        this._controller = controller;
        this._daemon = controller._daemon;
        this._bus = bus;
        this._lines = new Map();
        this._pending = 0;
        this._previous = this._daemon.state.system?.battery;
        const daemon = this._daemon;
        daemon.powerFeedback = this;
        this._changed = daemon.connect('changed', (_daemon, key) => {
            if (key !== 'system')
                return;
            const current = daemon.state.system?.battery;
            const previous = this._previous;
            this._previous = current;
            if (this._lines.size || !current || !previous || current.plugged === previous.plugged)
                return;
            this._schedule(current.plugged, 350);
        });
        this._properties = bus.signal_subscribe(UPOWER, PROPS, 'PropertiesChanged', null, DEVICE,
            Gio.DBusSignalFlags.NONE, (_bus, _sender, path, _iface, _signal, parameters) => {
                if (!path.startsWith(LINE))
                    return;
                const [, changed, invalidated] = parameters.deep_unpack();
                if (changed.Online)
                    this._line(path, changed.Online.get_boolean());
                else if (invalidated.includes('Online'))
                    this._readLine(path);
            });
        this._devices = bus.signal_subscribe(UPOWER, UPOWER, null, ROOT, null, Gio.DBusSignalFlags.NONE,
            (_bus, _sender, _path, _iface, signal, parameters) => {
                if (!['DeviceAdded', 'DeviceRemoved'].includes(signal))
                    return;
                const [path] = parameters.deep_unpack();
                if (!path.startsWith(LINE))
                    return;
                if (signal === 'DeviceAdded')
                    this._readLine(path);
                else
                    this._lines.delete(path);
            });
        this._watch = Gio.bus_watch_name_on_connection(bus, UPOWER, Gio.BusNameWatcherFlags.NONE, () => {
            this._request(ROOT, UPOWER, 'EnumerateDevices', null, paths => {
                for (const path of paths.filter(p => p.startsWith(LINE)))
                    this._readLine(path);
            });
        }, () => this._reset());
    }

    /** Supersede only the battery-derived cable event while a physical input is reporting. */
    handled() {
        if (this._lines.size)
            return true;
        this._cancel();
        return false;
    }

    _request(path, iface, method, args, done) {
        this._requests ??= new Gio.Cancellable();
        const token = this._requests;
        this._bus.call(UPOWER, path, iface, method, args, null, Gio.DBusCallFlags.NO_AUTO_START,
            3000, token, (bus, result) => {
                let reply;
                try {
                    reply = bus.call_finish(result);
                } catch (_e) {
                    return; // UPower may have gone away. Keep isled as the fallback.
                }
                if (token === this._requests)
                    done(reply.deep_unpack()[0]);
            });
    }

    _readLine(path) {
        this._request(path, PROPS, 'Get', new GLib.Variant('(ss)', [DEVICE, 'Online']),
            value => this._line(path, value.get_boolean()));
    }

    _line(path, online) {
        const previous = this._lines.get(path);
        const wasPlugged = [...this._lines.values()].some(Boolean);
        this._lines.set(path, online);
        const plugged = [...this._lines.values()].some(Boolean);
        if (previous === undefined) {
            this._cancel(); // No alert at login or after a UPower restart.
            return;
        }
        if (wasPlugged !== plugged)
            this._schedule(plugged, 100);
    }

    _schedule(plugged, delay) {
        this._cancel();
        this._pending = GLib.timeout_add(GLib.PRIORITY_DEFAULT, delay, () => {
            this._pending = 0;
            const battery = this._daemon.state.system?.battery;
            if (!this._controller._destroying && Number.isFinite(battery?.percent)) {
                // Use Isle's native event handler, ring, percentage, timeout and auto-hide.
                this._daemon.emit('system-event', {kind: 'power', plugged, percent: battery.percent});
            }
            return GLib.SOURCE_REMOVE;
        });
    }

    _cancel() {
        if (this._pending)
            GLib.Source.remove(this._pending);
        this._pending = 0;
    }

    _reset() {
        this._cancel();
        this._requests?.cancel();
        this._requests = null;
        this._lines.clear();
    }

    destroy() {
        Gio.bus_unwatch_name(this._watch);
        this._bus.signal_unsubscribe(this._properties);
        this._bus.signal_unsubscribe(this._devices);
        this._bus = null;
        this._reset();
        if (!this._daemon._destroyed)
            this._daemon.disconnect(this._changed);
        this._daemon.powerFeedback = null;
    }
}
