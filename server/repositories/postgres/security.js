const postgres = require("../../postgres");

async function isIpBlocked(ip, fallbackIp = "", client = postgres) {
  const { rows } = await client.query(
    `select 1
     from blocked_ips
     where active = true
       and (ip = $1 or ip = $2)
     limit 1`,
    [ip, fallbackIp]
  );
  return Boolean(rows[0]);
}

module.exports = {
  isIpBlocked
};
