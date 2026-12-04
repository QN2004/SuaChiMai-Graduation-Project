import { Hub } from '../ui';
import CustomersPage from './CustomersPage';
import OrdersPage from './OrdersPage';
import WebOrdersPage from './WebOrdersPage';

export default function OrdersHub() {
  return (
    <Hub
      title="Đơn hàng"
      tabs={[
        ['counter', 'Tại quầy', <OrdersPage />],
        ['web', 'Đặt trên web', <WebOrdersPage />],
        ['customers', 'Khách hàng', <CustomersPage />]
      ]}
    />
  );
}
