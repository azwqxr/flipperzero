
let eventLoop = require("event_loop");
let gui = require("gui");
let dialogView = require("gui/dialog");
let badusb = require("badusb");
let notify = require("notification");

// configs
const CHECK_INTERVAL_MS = 500;

let state = {
    isSending: false,
    stopped: false,
    lastLedState: null,
    lastText: ""
};

// init
print("Initializing BadUSB...");
badusb.setup();

// create gui
let dialog = dialogView.makeWith({
    header: "azwqxrOS anti-kick",
    text: "please connect usb",
    left: "start",
    right: "exit"
});

// handle gui
eventLoop.subscribe(
    dialog.input,
    function (_subscription, button, state, badusb, dialog, eventLoop) {

        if (button === "left") {
            if (!badusb.isConnected()) {
                dialog.set("text", "please connect usb");
                state.lastText = "please connect usb";
                return;
            }

            if (!state.isSending) {
                badusb.hold("SPACE");
                state.isSending = true;

                dialog.set("text", "script running");
                dialog.set("right", "stop");

                state.lastText = "script running";
            }
        }

        if (button === "right") {
            if (state.isSending) {
                badusb.release();
                state.isSending = false;

                dialog.set("right", "exit");

                let message = badusb.isConnected()
                    ? "system ready"
                    : "please connect usb";

                dialog.set("text", message);
                state.lastText = message;
            } else {
                state.stopped = true;
                badusb.release();
                eventLoop.stop();
            }
        }
    },
    state,
    badusb,
    dialog,
    eventLoop
);

let timer = eventLoop.timer(
    "periodic",
    CHECK_INTERVAL_MS
);

eventLoop.subscribe(
    timer,
    function (_subscription, _item, state, badusb, notify, dialog) {

        if (state.stopped) return;

        let connected = badusb.isConnected();

        // stop if disconnect
        if (!connected && state.isSending) {
            badusb.release();
            state.isSending = false;
            dialog.set("right", "exit");
        }

        // update gui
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

eventLoop.subscribe(
    gui.viewDispatcher.navigation,
    function (_subscription, _item, state, badusb, eventLoop) {

        state.stopped = true;
        state.isSending = false;

        badusb.release();
        eventLoop.stop();
    },
    state,
    badusb,
    eventLoop
);

// show gui
gui.viewDispatcher.switchTo(dialog);

eventLoop.run();

badusb.release();
badusb.quit();

print("Goodbye, world!");
