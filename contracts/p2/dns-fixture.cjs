// Loaded only by the local Next process in check.sh. No production configuration flag.
const { Resolver } = require("node:dns/promises");
const fs = require("node:fs");
if (
  process.env.TEAM_ORIGIN !== "http://127.0.0.1:3089" ||
  !process.env.TEST_TXT
)
  throw Error("Local fixture only");
Resolver.prototype.resolveTxt = async function (host) {
  if (host !== "_underflow.studio.invalid.") throw Error("No DNS fixture");
  const txt = fs.readFileSync(process.env.TEST_TXT, "utf8");
  return [["ignored"], [txt.slice(0, 8), txt.slice(8)]];
};
