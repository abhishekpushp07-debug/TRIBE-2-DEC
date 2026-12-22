import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

const network = await readFile(
  new URL("../app/src/main/kotlin/dev/tribe/app/shell/NetworkStatus.kt", import.meta.url),
  "utf8",
);
const bridge = network.slice(network.indexOf("internal fun offlineStatus("));

test("P006 offline Home keeps the latest Android status during callback bursts", () => {
  assert.match(bridge, /callbackFlow \{[\s\S]*\}\s*\.conflate\(\)\.distinctUntilChanged\(\)\s*$/u);
  assert.match(bridge, /state\.lost\(network\)\s*trySend\(state\.offline\)/u);
  assert.match(
    bridge,
    /state\.capabilities\(network, capabilities\.usable\(\)\)\s*trySend\(state\.offline\)/u,
  );
  assert.match(bridge, /state\.blocked\(network, blocked\)\s*trySend\(state\.offline\)/u);
  assert.doesNotMatch(bridge, /delay\(|Thread\.sleep|runBlocking|trySendBlocking/u);
});

test("P006 offline Home waits for validation after a default route changes", () => {
  assert.match(
    bridge,
    /onAvailable\(network: Network\) \{\s*state\.available\(network\)\s*trySend\(state\.offline\)/u,
  );
  assert.match(network, /active = network\s*validated = false\s*restricted = false/u);
  assert.ok(network.includes("if (network == active) validated = usable"));
  assert.ok(network.includes("if (network == active) active = null"));
  assert.ok(network.includes("NET_CAPABILITY_INTERNET) &&"));
  assert.ok(network.includes("NET_CAPABILITY_VALIDATED)"));
});

test("P006 offline Home takes a snapshot even if callback registration fails", () => {
  const install = bridge.indexOf("service.registerDefaultNetworkCallback");
  const snapshot = bridge.indexOf("service.activeNetwork");
  const finish = bridge.indexOf("if (registered) awaitClose() else close()");
  assert.ok(install > 0 && snapshot > install && finish > snapshot);
  assert.doesNotMatch(bridge.slice(install, snapshot), /return@callbackFlow|close\(\)/u);
  assert.match(bridge, /Handler\(Looper\.getMainLooper\(\)\)\)\s*\} != null/u);
  assert.match(
    bridge,
    /service\.getNetworkCapabilities\(network\)\.usable\(\)\)\s*\}\s*trySend\(state\.offline\)/u,
  );
  assert.match(
    bridge,
    /finally \{\s*if \(registered\) displayOption \{ service\.unregisterNetworkCallback\(listener\) \}/u,
  );
});

test("P006 offline Home rejects a captive route even with stale validation", () => {
  assert.ok(network.includes("private fun NetworkCapabilities?.usable()"));
  assert.match(
    network,
    /NET_CAPABILITY_VALIDATED\) &&\s*!hasCapability\(NetworkCapabilities\.NET_CAPABILITY_CAPTIVE_PORTAL\) &&/u,
  );
  assert.ok(bridge.includes("capabilities.usable()"));
  assert.ok(bridge.includes("service.getNetworkCapabilities(network).usable()"));
});

test("P006 offline Home requires an unsuspended route only from Android 28", () => {
  assert.match(
    network,
    /\(Build\.VERSION\.SDK_INT < Build\.VERSION_CODES\.P \|\|\s*hasCapability\(NetworkCapabilities\.NET_CAPABILITY_NOT_SUSPENDED\)\)/u,
  );
  assert.ok(network.includes("active == null || !validated || restricted"));
  assert.ok(network.includes("if (network == active) restricted = blocked"));
});
