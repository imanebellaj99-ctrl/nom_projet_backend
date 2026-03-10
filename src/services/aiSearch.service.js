const { searchRapportsHybrid } = require("./rapportSearch.service");

async function searchRapportsAI({ role, userId, query, limit = 20, offset = 0 }) {
  return searchRapportsHybrid({ role, userId, query, limit, offset });
}

module.exports = { searchRapportsAI };
