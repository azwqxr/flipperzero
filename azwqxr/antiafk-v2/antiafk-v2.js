
let eventLoop = require("event_loop");
let gui = require("gui");
let dialogView = require("gui/dialog");
let numberInputView = require("gui/number_input");
let badusb = require("badusb");
let notify = require("notification");

// Configuration
const TIMER_TICK_MS = 50;
const STATUS_INTERVAL_MS = 500;
const MIN_INTERVAL_MS = 100;
const MAX_INTERVAL_MS = 60000;

// State
let state = {
    isSending: false,
    stopped: false,
    inIntervalMenu: false,

    pressIntervalMs: 1000,
    pressElapsed: 0,

    lastLedState: null,
    lastText: ""
};

// Initialize BadUSB
print("Initializing BadUSB...");
badusb.setup();

// Main GUI
let dialog = dialogView.makeWith({
    header: "azwqxrOS anti-kick",
    text: "please connect usb",
    left: "start",
    center: "interval",
    right: "exit"
});

// Interval settings screen
let intervalInput = numberInputView.makeWith({
    header: "Interval (milliseconds)",
    minValue: MIN_INTERVAL_MS,
    maxValue: MAX_INTERVAL_MS,
    defaultValue: state.pressIntervalMs
});

// Handle main GUI buttons
eventLoop.subscribe(
    dialog.input,
    function (
        _subscription,
        button,
        state,
        badusb,
        dialog,
        intervalInput,
        gui,
        eventLoop
    ) {

        if (button === "left") {

            if (!badusb.isConnected()) {
                dialog.set("text", "please connect usb");
                state.lastText = "please connect usb";
                return;
            }

            if (!state.isSending) {
                badusb.press("SPACE");

                state.isSending = true;
                state.pressElapsed = 0;

                dialog.set("text", "script running");
                dialog.set("right", "stop");

                state.lastText = "script running";
            }
        }

        if (button === "center") {

            // Open interval settings
            intervalInput.set(
                "defaultValue",
                state.pressIntervalMs
            );

            state.inIntervalMenu = true;
            gui.viewDispatcher.switchTo(intervalInput);
        }

        if (button === "right") {

            if (state.isSending) {

                // Stop AFK
                state.isSending = false;
                state.pressElapsed = 0;

                badusb.release();

                dialog.set("right", "exit");

                let message = badusb.isConnected()
                    ? "system ready"
                    : "please connect usb";

                dialog.set("text", message);
                state.lastText = message;

            } else {

                // Exit program
                state.stopped = true;

                badusb.release();
                eventLoop.stop();
            }
        }
    },
    state,
    badusb,
    dialog,
    intervalInput,
    gui,
    eventLoop
);

// Handle interval input
eventLoop.subscribe(
    intervalInput.input,
    function (
        _subscription,
        value,
        state,
        dialog,
        gui
    ) {
        state.pressIntervalMs = value;
        state.pressElapsed = 0;

        dialog.set("text", "interval updated");
        state.lastText = "interval updated";

        state.inIntervalMenu = false;
        gui.viewDispatcher.switchTo(dialog);
    },
    state,
    dialog,
    gui
);

// Repeated SPACE press timer
let pressTimer = eventLoop.timer(
    "periodic",
    TIMER_TICK_MS
);

eventLoop.subscribe(
    pressTimer,
    function (
        _subscription,
        _item,
        state,
        badusb
    ) {

        if (state.stopped || !state.isSending) {
            return;
        }

        if (!badusb.isConnected()) {
            state.isSending = false;
            state.pressElapsed = 0;
            badusb.release();
            return;
        }

        state.pressElapsed += TIMER_TICK_MS;

        if (state.pressElapsed >= state.pressIntervalMs) {

            badusb.press("SPACE");

            state.pressElapsed = 0;
        }
    },
    state,
    badusb
);

// Status monitoring and LED
let statusTimer = eventLoop.timer(
    "periodic",
    STATUS_INTERVAL_MS
);

eventLoop.subscribe(
    statusTimer,
    function (
        _subscription,
        _item,
        state,
        badusb,
        notify,
        dialog
    ) {

        if (state.stopped) return;

        let connected = badusb.isConnected();

        // Stop AFK if USB disconnects
        if (!connected && state.isSending) {
            state.isSending = false;
            state.pressElapsed = 0;

            badusb.release();

            dialog.set("right", "exit");
        }

        // Update GUI text
        let currentText;

        if (!connected) {
            currentText = "please connect usb";
        } else if (state.isSending) {
            currentText = "script running";
        } else {
            currentText = "system ready";
        }

        if (currentText !== state.lastText) {
            dialog.set("text", currentText);
            state.lastText = currentText;
        }

        // LED status
        let currentLedState = state.isSending
            ? "green"
            : "red";

        if (currentLedState !== state.lastLedState) {
            notify.blink(currentLedState, "long");
            state.lastLedState = currentLedState;
        }
    },
    state,
    badusb,
    notify,
    dialog
);

// BACK button handling
eventLoop.subscribe(
    gui.viewDispatcher.navigation,
    function (
        _subscription,
        _item,
        state,
        badusb,
        eventLoop,
        gui,
        dialog
    ) {

        if (state.inIntervalMenu) {

            // BACK from interval settings returns to main GUI
            state.inIntervalMenu = false;
            gui.viewDispatcher.switchTo(dialog);

        } else {

            // BACK from main GUI exits
            state.stopped = true;
            state.isSending = false;

            badusb.release();
            eventLoop.stop();
        }
    },
    state,
    badusb,
    eventLoop,
    gui,
    dialog
);

// Display GUI
gui.viewDispatcher.switchTo(dialog);

// Run
eventLoop.run();

// Cleanup
badusb.release();
badusb.quit();

print("Goodbye, World!");
