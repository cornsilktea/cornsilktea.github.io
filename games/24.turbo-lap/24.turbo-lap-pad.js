"use strict";
class TurboDrivePad {
    constructor(box, buttons, touchFirst, onPress) {
        this.box = box;
        this.buttons = buttons;
        this.onPress = onPress;
        this.keys = { up: false, down: false, left: false, right: false };
        this.pressed = { left: false, right: false, brake: false };
        this.owners = new Map();
        this.touchDevice = false;
        this.shown = false;
        this.useTouch(touchFirst);
        window.addEventListener("pointerdown", event => { if (event.pointerType === "touch" && !this.touchDevice)
            this.useTouch(true); }, true);
        window.addEventListener("blur", () => this.releaseKeys());
        this.names().forEach(name => this.listen(buttons[name]));
    }
    read() {
        const touch = this.pressed, brake = this.shown && (touch.brake || (touch.left && touch.right));
        return {
            up: this.keys.up || (this.shown && !brake),
            down: this.keys.down || brake,
            left: this.keys.left || (this.shown && touch.left && !touch.right),
            right: this.keys.right || (this.shown && touch.right && !touch.left)
        };
    }
    useTouch(on) { this.touchDevice = on; document.body.classList.toggle("touch", on); }
    showWhile(driving) {
        const show = this.touchDevice && driving;
        if (show === this.shown)
            return;
        this.shown = show;
        this.box.hidden = !show;
        this.owners.clear();
        this.refresh();
    }
    key(event, down) {
        if (down && this.touchDevice && event.code && event.key !== "Unidentified")
            this.useTouch(false);
        const name = TurboDrivePad.pedalOf(event);
        if (!name)
            return false;
        this.keys[name] = down;
        return true;
    }
    releaseKeys() { this.keys.up = this.keys.down = this.keys.left = this.keys.right = false; }
    static pedalOf(event) {
        if (event.key === "ArrowUp" || event.code === "KeyW")
            return "up";
        if (event.key === "ArrowDown" || event.code === "KeyS")
            return "down";
        if (event.key === "ArrowLeft" || event.code === "KeyA")
            return "left";
        return event.key === "ArrowRight" || event.code === "KeyD" ? "right" : null;
    }
    names() { return Object.keys(this.buttons); }
    listen(button) {
        button.addEventListener("pointerdown", event => {
            event.preventDefault();
            this.onPress();
            try {
                button.setPointerCapture(event.pointerId);
            }
            catch (error) {
                this.owners.delete(event.pointerId);
            }
            this.owners.set(event.pointerId, this.buttonAt(event.clientX, event.clientY));
            this.refresh();
        });
        button.addEventListener("pointermove", event => {
            if (!this.owners.has(event.pointerId))
                return;
            const name = this.buttonAt(event.clientX, event.clientY);
            if (name !== this.owners.get(event.pointerId)) {
                this.owners.set(event.pointerId, name);
                this.refresh();
            }
        });
        const release = (event) => { this.owners.delete(event.pointerId); this.refresh(); };
        button.addEventListener("pointerup", release);
        button.addEventListener("pointercancel", release);
    }
    buttonAt(x, y) {
        const slop = TurboDrivePad.HIT_SLOP_PX;
        return this.names().find(name => { const r = this.buttons[name].getBoundingClientRect(); return x >= r.left - slop && x <= r.right + slop && y >= r.top - slop && y <= r.bottom + slop; }) || null;
    }
    refresh() {
        const held = new Set(this.owners.values());
        this.names().forEach(name => { this.pressed[name] = held.has(name); this.buttons[name].classList.toggle("on", held.has(name)); });
    }
}
TurboDrivePad.HIT_SLOP_PX = 12;
