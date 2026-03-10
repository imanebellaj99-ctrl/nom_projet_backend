const bcrypt = require("bcrypt");

(async () => {
  const plain = process.argv[2];
  if (!plain) {
    console.log("Usage: node tools/hash.js motdepasse");
    process.exit(1);
  }
  const hash = await bcrypt.hash(plain, 10);
  console.log("HASH =", hash);
})();
