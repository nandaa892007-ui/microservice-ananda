require('dotenv').config();
const app = require('./app')
const { log } = require('./observability');

const PORT = process.env.PORT || 3000

app.listen(PORT, () => {
    log.info(`Product service berjalan di http://localhost:${PORT}`, { port: Number(PORT) });
})