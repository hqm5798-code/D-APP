const { readFileSync } = require('node:fs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { initializeTestEnvironment, assertSucceeds, assertFails } = require('@firebase/rules-unit-testing');
const { ref, set, get, update, remove, onDisconnect, goOffline, goOnline, serverTimestamp } = require('firebase/database');

test('V18 pairing, foreground GPS, disconnect and revocation', { timeout: 60000 }, async () => {
  const env = await initializeTestEnvironment({
    projectId: 'demo-d-app',
    database: { rules: readFileSync('firebase/database.rules.json', 'utf8') },
  });
  try {
    const a = env.authenticatedContext('host').database();
    const b = env.authenticatedContext('guest').database();
    const outsider = env.authenticatedContext('outsider').database();
    const anonymous = env.unauthenticatedContext().database();
    const id = 'a'.repeat(48);
    const expired = 'b'.repeat(48);
    const pair = 'pairs18/' + id;
    const live = 'live18/' + id;
    const host = live + '/host';
    const guest = live + '/guest';
    const leaseA = '1'.repeat(48);
    const leaseB = '2'.repeat(48);
    const ping = lease => ({ lease, time: serverTimestamp() });
    const point = lease => ({ ...ping(lease), lat: 10, lon: 20, acc: 5 });

    await env.withSecurityRulesDisabled(context => set(ref(context.database(), 'pairs18/' + expired),
      { host: 'host', hostName: 'Hổ nhỏ', created: Date.now() - 700000 }));
    await assertFails(set(ref(b, 'pairs18/' + expired + '/guest'), { uid: 'guest', name: 'Mèo nhỏ' }));
    await assertSucceeds(set(ref(a, pair), { host: 'host', hostName: 'Hổ nhỏ', created: serverTimestamp() }));
    await assertFails(get(ref(outsider, pair)));
    await assertFails(set(ref(outsider, pair + '/guest'), { uid: 'guest', name: 'Mèo nhỏ' }));
    await assertSucceeds(set(ref(b, pair + '/guest'), { uid: 'guest', name: 'Mèo nhỏ' }));
    await assertFails(set(ref(outsider, pair + '/guest'), { uid: 'outsider', name: 'Thiết bị khác' }));
    await assertFails(set(ref(a, pair + '/cancelled'), true));
    await assertFails(set(ref(outsider, host + '/presence'), ping(leaseA)));
    await assertSucceeds(onDisconnect(ref(a, host)).remove());
    await assertSucceeds(set(ref(a, host + '/presence'), ping(leaseA)));
    await assertFails(set(ref(a, host + '/gps'), point(leaseA)));
    await assertSucceeds(set(ref(b, guest + '/presence'), ping(leaseB)));
    await assertFails(set(ref(a, host + '/gps'), point(leaseB)));
    await assertSucceeds(set(ref(a, host + '/gps'), point(leaseA)));
    await assertSucceeds(get(ref(b, host + '/gps')));
    await assertFails(get(ref(outsider, host + '/gps')));
    await assertFails(get(ref(anonymous, host + '/gps')));
    await assertFails(get(ref(b, live)));
    await assertFails(set(ref(outsider, pair + '/revoked'), true));

    goOffline(a);
    for (let i = 0; i < 30; i++) {
      if (!(await get(ref(b, host + '/presence'))).exists()) break;
      await new Promise(resolve => setTimeout(resolve, 200));
    }
    assert.equal((await get(ref(b, host + '/presence'))).exists(), false);
    assert.equal((await get(ref(b, pair))).child('host').val(), 'host');
    await assertFails(get(ref(b, host + '/gps')));
    await assertFails(set(ref(b, guest + '/gps'), point(leaseB)));

    goOnline(a);
    await assertSucceeds(onDisconnect(ref(a, host)).remove());
    await assertSucceeds(set(ref(a, host + '/presence'), ping(leaseA)));
    await assertSucceeds(set(ref(b, guest + '/presence'), ping(leaseB)));
    await assertSucceeds(set(ref(a, host + '/gps'), point(leaseA)));
    await assertSucceeds(update(ref(b), { [pair + '/revoked']: true, [live]: null }));
    await assertFails(get(ref(a, host + '/gps')));
    await assertFails(set(ref(a, host + '/presence'), ping(leaseA)));
    await assertFails(set(ref(a, pair + '/revoked'), null));
    await assertFails(remove(ref(a, pair)));
    assert.equal((await get(ref(a, pair))).child('revoked').val(), true);
  } finally {
    await env.cleanup();
  }
});
