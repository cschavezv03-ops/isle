# Standalone island on a GNOME laptop

This branch includes the optional standalone island and two laptop-specific integrations. Use the regular source installer from this branch. If you used the separate `isle-hide-panel@local` prototype, disable that helper before using the integrated mode. GNOME Shell loads changed extension code at the next sign-in.

In Isle's preferences, turn on **Hide the top bar** and choose **Glass**, 50% tint, **Notch**, **Beside windows**, a one-second delay and **Out of sight**. Enable **Reveal in full screen** and alerts over full-screen apps if desired. Turn on the System and Devices pages to include them in the header. These choices remain optional.

![Standalone clock](images/standalone/desktop.webp)

Use the menu button beside the gear or Super+S to open GNOME Quick Settings. Panel-only indicators are hidden. The native Quick Settings grid retains controls provided by extensions.

![Quick Settings below the island](images/standalone/settings.webp)

Press Super to use Activities. The island stays clear of search.

![Activities search](images/standalone/overview.webp)

## Additional behaviour on this branch

- **Power feedback.** With power alerts enabled, plug and unplug events use the physical adapter's UPower Online state where available. The existing Isle animation can appear through Do Not Disturb. Battery-derived events remain the fallback. This does not change charging limits.
- **Dash2Dock Animated.** With auto-hide on and pressure disabled, resting the pointer for 180 ms in the hidden bottom dock's footprint requests its normal reveal. This uses the dock's internal interface, tested with version 92 on GNOME 50. It does not install the dock or change its preferences.

Turning off **Hide the top bar** restores the panel and disables both integrations.
