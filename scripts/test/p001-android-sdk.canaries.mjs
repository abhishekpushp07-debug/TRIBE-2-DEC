// @ts-check
// P001-A.I: the secret-bearing environment variables (spec R4), each with a canary value. The unit tests run the
// installer with these values and compare the whole output of every run, so any part of a value is caught, in any
// case; the integration test looks for every part of 8 or more characters of the real values of the same names. The
// proxies point at a .invalid host, with a user and a password; the JVM option variables have two lines, as a value set
// from a multi-line CI block can.
const PROXY = "http://canary-user:canary-pass@canary-proxy.invalid:9";
const JVM = "-Dcanary.first=canary-first-line\n-Dcanary.second=canary-second-line";
export const CANARIES = {
  JAVA_TOOL_OPTIONS: JVM, _JAVA_OPTIONS: JVM, JDK_JAVA_OPTIONS: JVM,
  HTTPS_PROXY: PROXY, https_proxy: PROXY, HTTP_PROXY: PROXY, http_proxy: PROXY, ALL_PROXY: PROXY, all_proxy: PROXY,
  NO_PROXY: "canary-no-proxy.invalid", no_proxy: "canary-no-proxy.invalid", CLOUDSDK_PROXY_ADDRESS: "canary-cloudsdk-proxy.invalid",
  GH_TOKEN: "canary-gh-token", GITHUB_TOKEN: "canary-github-token", CLOUDSDK_AUTH_ACCESS_TOKEN: "canary-cloudsdk-token",
  AWS_ACCESS_KEY_ID: "canary-aws-access-key-id", AWS_SECRET_ACCESS_KEY: "canary-aws-secret-access-key",
};
