import { Hub } from '../ui';
import CashPage from './CashPage';
import ClosingPage from './ClosingPage';
import OverviewPage from './OverviewPage';

export default function DayHub() {
  return (
    <Hub
      title="Cuối ngày"
      tabs={[
        ['summary', 'Tổng quan', <OverviewPage />],
        ['cash', 'Thu chi', <CashPage />],
        ['closing', 'Chốt ca', <ClosingPage />]
      ]}
    />
  );
}
