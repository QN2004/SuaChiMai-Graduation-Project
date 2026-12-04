import app from './app.js';
import { startStockSync } from './services/stock.service.js';
import { startPaymentExpiry } from './services/paymentExpiry.service.js';

const port = process.env.PORT || 5000;

app.listen(port, '0.0.0.0', () => {
  console.log(`Milk Store API: http://localhost:${port}`);
  console.log(`Swagger UI: http://localhost:${port}/api/docs`);
  startStockSync();
  startPaymentExpiry();
});
