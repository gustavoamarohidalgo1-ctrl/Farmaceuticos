require("dotenv").config();

const { runRetention } = require("../services/retention");

if (require.main === module) {
  runRetention()
    .then((result) => {
      console.log(JSON.stringify(result, null, 2));
    })
    .catch((error) => {
      console.error(error.message);
      process.exitCode = 1;
    });
}

module.exports = {
  runRetention
};
