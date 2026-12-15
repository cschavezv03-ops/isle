// SPDX-License-Identifier: GPL-3.0-or-later
import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {cursorTracker} from './compat.js';

const DOCK = 'dash2dock-lite@icedman.github.com';
const BUTTONS = Clutter.ModifierType.BUTTON1_MASK | Clutter.ModifierType.BUTTON2_MASK |
    Clutter.ModifierType.BUTTON3_MASK;

// Let the dock handle overlap and animation. Never add an input surface
// in front of a window or change a dock actor, method or preference.
export class DockReveal {
    constructor() {
        this._tracker = cursorTracker();
        this._signal = this._tracker.connect('position-invalidated', () => this._check());
        this._pending = 0;
        this._candidate = null;
    }

    _target() {
        if (Main.overview.visible || Main.modalCount || Main.sessionMode.isLocked)
            return null;
        const [x, y, buttons] = global.get_pointer();
        if (buttons & BUTTONS)
            return null;
        const extension = Main.extensionManager.lookup(DOCK)?.stateObj;
        if (!extension?.autohide_dash || extension.pressure_sense)
            return null;
        for (const dock of extension.docks ?? []) {
            const m = dock._monitor;
            if (!dock._hidden || !dock.dash || !dock.dwell?.mapped || !dock.autohider?._enabled ||
                !m || m.inFullscreen || dock.dwell.y < m.y + m.height - 4)
                continue;
            const rect = dock.struts;
            if (rect && x >= rect.x && x < rect.x + rect.width && y >= rect.y && y < m.y + m.height)
                return dock;
        }
        return null;
    }

    _check() {
        const target = this._target();
        if (target === this._candidate)
            return;
        this._cancel();
        if (!target)
            return;
        this._candidate = target;
        this._pending = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 180, () => {
            this._pending = 0;
            this._candidate = null;
            if (target === this._target())
                target.autohider._onEnterEvent?.();
            return GLib.SOURCE_REMOVE;
        });
    }

    _cancel() {
        if (this._pending)
            GLib.Source.remove(this._pending);
        this._pending = 0;
        this._candidate = null;
    }

    destroy() {
        this._tracker.disconnect(this._signal);
        this._cancel();
    }
}
