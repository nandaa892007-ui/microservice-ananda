const express = require('express');
const cors = require('cors');
const { requestContext, accessLog } = require('./observability');
const productRoutes = require('./routes/productRoutes');

const app = express()

app.use(cors({ exposedHeaders: ['X-Request-Id'] }));
app.use(requestContext);
app.use(accessLog);
app.use(express.json({ limit: '10mb' }));

app.get('/health', (req, res) => {
    res.json({
        status: "ok",
        service: "product-service"
    });
});

app.use("/products", productRoutes)

app.use((req, res) => {
    res.status(404).json({
        message: "Endpoint tidak dikenal"
    })
})

module.exports = app;