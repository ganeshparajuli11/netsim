import test from 'node:test';
import assert from 'node:assert/strict';
import { Network } from '../src/engine/network.js';
import { createDevice, serializeNetwork } from '../src/engine/factory.js';
import { History } from '../src/engine/history.js';
import { ios, cmd } from './helpers.js';

const snapshot = (net) => JSON.stringify(serializeNetwork(net));

/** PC0 - Router0 - PC1, configured and built without the history. */
function lan() {
  const net = new Network();
  const pc0 = createDevice(net, 'pc', { x: 0, y: 0 });
  const r = createDevice(net, 'router', { x: 100, y: 0 });
  const pc1 = createDevice(net, 'pc', { x: 200, y: 0 });
  net.connect(pc0.ports[0], r.ports[0]);
  net.connect(r.ports[1], pc1.ports[0]);
  ios(r).run(`enable
    configure terminal
    interface g0/0
    ip address 10.1.0.1 255.255.255.0
    no shutdown
    interface g0/1
    ip address 10.2.0.1 255.255.255.0
    no shutdown`);
  pc0.setStatic({ ip: '10.1.0.10', mask: '255.255.255.0', gateway: '10.1.0.1' });
  pc1.setStatic({ ip: '10.2.0.10', mask: '255.255.255.0', gateway: '10.2.0.1' });
  return { net, pc0, r, pc1, h: new History(net) };
}

const pings = (net, pc, ip) => /Reply from/.test(cmd(pc).run(`ping ${ip}`, net));

test('undoing every kind of edit gives back the same saved file, and redo repeats it', () => {
  const { net, pc0, r, pc1, h } = lan();
  const states = [snapshot(net)];
  const step = (fn) => { fn(); states.push(snapshot(net)); };
  let sw;
  step(() => { sw = h.addDevice('switch', { x: 50, y: 50 }); });
  step(() => h.connect(sw.ports[0], r.ports[2]));
  step(() => { const from = { x: pc1.x, y: pc1.y }; pc1.x = 300; h.recordMove(pc1, from); });
  step(() => h.removeLink(pc0.ports[0].link));
  assert.equal(pc0.ports[0].link, null);
  assert.equal(net.links.size, 2);
  step(() => h.removeDevice(r)); // in the middle of the device list, with two cables left
  assert.ok(!net.devices.has(r.id));
  assert.equal(net.links.size, 0);
  step(() => h.removeDevice(pc0));
  assert.ok(!net.devices.has(pc0.id));
  for (let pass = 0; pass < 2; pass++) {
    for (let i = states.length - 2; i >= 0; i--) { h.undo(); assert.equal(snapshot(net), states[i], `undo to state ${i}`); }
    assert.equal(h.undo(), null);
    for (let i = 1; i < states.length; i++) { h.redo(); assert.equal(snapshot(net), states[i], `redo to state ${i}`); }
    assert.equal(h.redo(), null);
  }
});

test('a deleted router comes back configured, cabled and forwarding', () => {
  const { net, pc0, r, h } = lan();
  assert.ok(pings(net, pc0, '10.2.0.10'));
  h.removeDevice(r);
  net.runFor(5000);
  assert.equal(net.links.size, 0);
  assert.ok(!pings(net, pc0, '10.2.0.10'));
  const step = h.undo();
  assert.equal(step.device, r);
  assert.equal(net.links.size, 2);
  assert.ok(pings(net, pc0, '10.2.0.10'));
});

test('redoing an add keeps what was configured before the undo', () => {
  const net = new Network();
  const h = new History(net);
  const pc = h.addDevice('pc', { x: 4, y: 8 });
  pc.setStatic({ ip: '10.0.0.5', mask: '255.0.0.0' });
  h.undo();
  assert.equal(net.devices.size, 0);
  h.redo();
  assert.equal(net.devices.get(pc.id).nic.ip, '10.0.0.5');
});

for (const [proto, config, code] of [
  ['RIP', 'router rip\nversion 2\nnetwork 10.0.0.0\nnetwork 192.168.0.0\nnetwork 192.168.1.0', 'R'],
  ['OSPF', 'router ospf 1\nnetwork 0.0.0.0 255.255.255.255 area 0', 'O'],
]) {
  test(`${proto} converges again after a deleted router is brought back`, () => {
    const net = new Network();
    const h = new History(net);
    const a = h.addDevice('router', { x: 0, y: 0 });
    const b = h.addDevice('router', { x: 100, y: 0 });
    const pc = h.addDevice('pc', { x: 200, y: 0 });
    h.connect(a.ports[0], b.ports[0]);
    h.connect(b.ports[1], pc.ports[0]);
    ios(a).run(`enable\nconfigure terminal\ninterface g0/0\nip address 192.168.0.1 255.255.255.0\nno shutdown\nexit\n${config}`);
    ios(b).run(`enable\nconfigure terminal\ninterface g0/0\nip address 192.168.0.2 255.255.255.0\nno shutdown\ninterface g0/1\nip address 192.168.1.1 255.255.255.0\nno shutdown\nexit\n${config}`);
    const learned = () => new RegExp(`^${code} .*192\\.168\\.1\\.0`, 'm').test(ios(a).run('enable\nshow ip route'));
    net.runFor(120000);
    assert.ok(learned(), 'learned before the delete');
    h.removeDevice(b);
    net.runFor(300000); // long enough for every timer on the deleted router to run out
    assert.ok(!learned(), 'forgotten after the delete');
    h.undo();
    net.runFor(120000);
    assert.ok(learned(), 'learned again after the undo');
    net.runFor(600000);
    assert.ok(learned(), 'still there much later, so periodic timers run again');
  });
}

test('spanning tree blocks a loop again after undo', () => {
  const net = new Network();
  const h = new History(net);
  const [s0, s1, s2] = [0, 1, 2].map((i) => h.addDevice('switch', { x: i * 100, y: 0 }));
  h.connect(s0.ports[0], s1.ports[0]);
  h.connect(s1.ports[1], s2.ports[1]);
  h.connect(s2.ports[0], s0.ports[1]);
  const blocked = () => [s0, s1, s2].flatMap((s) => s.ports.filter((p) => p.isUp() && !s.stp.forwarding(p))).length;
  assert.equal(blocked(), 1);
  h.removeDevice(s1);
  assert.equal(blocked(), 0);
  h.undo();
  assert.equal(blocked(), 1);
});

test('a new edit clears redo, and labels use the current device name', () => {
  const net = new Network();
  let changes = 0;
  const h = new History(net, { onChange: () => { changes++; } });
  assert.equal(h.undoLabel, null);
  const a = h.addDevice('pc', { x: 0, y: 0 });
  const b = h.addDevice('pc', { x: 50, y: 0 });
  h.connect(a.ports[0], b.ports[0]);
  a.name = 'Desk';
  assert.equal(h.undoLabel, `add cable Desk to ${b.name}`);
  h.undo();
  assert.equal(h.redoLabel, `add cable Desk to ${b.name}`);
  h.removeDevice(b);
  assert.equal(h.redoLabel, null);
  assert.equal(h.undoLabel, `delete ${b.name}`);
  assert.equal(changes, 5);
});

test('refused cables, unmoved devices and devices already gone are not steps', () => {
  const { net, pc0, r, pc1, h } = lan();
  assert.throws(() => h.connect(pc0.ports[0], r.ports[2]), /in use/);
  h.recordMove(pc1, { x: pc1.x, y: pc1.y });
  net.removeDevice(pc1.id);
  h.removeDevice(pc1);
  assert.equal(h.undoLabel, null);
});

test('only the newest edits are kept', () => {
  const net = new Network();
  const h = new History(net, { limit: 3 });
  for (let i = 0; i < 5; i++) h.addDevice('pc', { x: i, y: 0 });
  while (h.undo());
  assert.equal(net.devices.size, 2);
});
