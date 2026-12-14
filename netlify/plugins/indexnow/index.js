// Pings IndexNow once a production deploy is live (onSuccess runs after the
// deploy is published). Never fails the deploy: a missed ping is harmless.
module.exports = {
  async onSuccess({ utils }) {
    if (process.env.CONTEXT !== "production") {
      console.log("IndexNow: not a production deploy, skipping.");
      return;
    }
    try {
      const { pingIndexNow } = await import("../../../scripts/ping-indexnow.mjs");
      const result = await pingIndexNow(["--days", "7"]);
      utils.status.show({
        title: "IndexNow",
        summary: result.ok
          ? `Submitted ${result.submitted} URL(s)`
          : `Not submitted (${result.reason || `HTTP ${result.status}`})`,
      });
    } catch (err) {
      console.log(`IndexNow ping failed: ${err.message}`);
    }
  },
};
