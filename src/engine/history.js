// Undo and redo for workspace edits: adding, moving and deleting devices, and adding and removing cables.
// Every edit goes through this class, which applies it to the network and remembers how to reverse it.
// Steps keep the live device object, so a deleted router comes back with its whole configuration.

import { createDevice } from './factory.js';

const LIMIT = 100;

const indexOf = (map, id) => [...map.keys()].indexOf(id);

/** Moves a map entry to `index`. The order decides what is drawn on top and the order in saved files. */
function moveTo(map, id, index) {
  const entries = [...map];
  const [entry] = entries.splice(indexOf(map, id), 1);
  entries.splice(index, 0, entry);
  map.clear();
  for (const [k, v] of entries) map.set(k, v);
}

export class History {
  /** `onChange` runs after every change to what can be undone or redone. */
  constructor(net, { limit = LIMIT, onChange = null } = {}) {
    this.net = net;
    this.limit = limit;
    this.onChange = onChange;
    this.done = [];
    this.undone = [];
  }

  /** What the next undo or redo would act on, such as "add PC0", or null when there is nothing. */
  get undoLabel() { return this.done.at(-1)?.label() ?? null; }
  get redoLabel() { return this.undone.at(-1)?.label() ?? null; }

  // ---------- edits ----------

  addDevice(type, pos) {
    const net = this.net;
    const device = createDevice(net, type, pos);
    this.push({
      device,
      label: () => `add ${device.name}`,
      undo: () => net.removeDevice(device.id),
      redo: () => net.addDevice(device),
    });
    return device;
  }

  /** Records a move that already happened (the canvas moves a device live while it is dragged). */
  recordMove(device, from) {
    const to = { x: device.x, y: device.y };
    if (from.x === to.x && from.y === to.y) return;
    const start = { x: from.x, y: from.y };
    this.push({
      device,
      label: () => `move ${device.name}`,
      undo: () => Object.assign(device, start),
      redo: () => Object.assign(device, to),
    });
  }

  removeDevice(device) {
    const net = this.net;
    const index = indexOf(net.devices, device.id);
    if (index < 0) return;
    const cables = [...net.links.values()]
      .filter((l) => l.a.device === device || l.b.device === device)
      .map((l) => this.cable(l));
    const redo = () => net.removeDevice(device.id);
    redo();
    this.push({
      device,
      label: () => `delete ${device.name}`,
      undo: () => {
        net.addDevice(device);
        moveTo(net.devices, device.id, index);
        for (const c of cables) this.plug(c); // lowest position first, so each one lands where it was
      },
      redo,
    });
  }

  /** Connects two ports. Throws, and records nothing, if the network refuses the cable. */
  connect(a, b, type) {
    const link = this.net.connect(a, b, type);
    const cable = this.cable(link);
    this.push({
      label: () => `add cable ${a.device.name} to ${b.device.name}`,
      undo: () => this.net.disconnect(a.link.id),
      redo: () => this.plug(cable),
    });
    return link;
  }

  removeLink(link) {
    if (!this.net.links.has(link.id)) return;
    const cable = this.cable(link);
    const { a, b } = link;
    this.net.disconnect(link.id);
    this.push({
      label: () => `remove cable ${a.device.name} to ${b.device.name}`,
      undo: () => this.plug(cable),
      redo: () => this.net.disconnect(a.link.id),
    });
  }

  // ---------- undo and redo ----------

  /** Reverses the last edit. Returns { label, device } (device only for device edits), or null. */
  undo() { return this.step(this.done, this.undone, 'undo'); }
  /** Applies the last undone edit again. Returns the same as undo(). */
  redo() { return this.step(this.undone, this.done, 'redo'); }

  step(from, to, action) {
    const entry = from.pop();
    if (!entry) return null;
    const label = entry.label();
    entry[action]();
    to.push(entry);
    this.onChange?.();
    return { label, device: entry.device || null };
  }

  push(entry) {
    this.done.push(entry);
    if (this.done.length > this.limit) this.done.shift();
    this.undone = [];
    this.onChange?.();
  }

  // A cable is remembered by its two ports: plugging it back in makes a new Link with a new id.
  cable(link) { return { a: link.a, b: link.b, type: link.type, index: indexOf(this.net.links, link.id) }; }
  plug({ a, b, type, index }) {
    const link = this.net.connect(a, b, type);
    moveTo(this.net.links, link.id, index);
  }
}
