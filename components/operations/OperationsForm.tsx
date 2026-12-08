import Notifications from "../workspace/Notifications";
import DispatchView from "./DispatchView";
import OrderBoard, { type BoardProps } from "../orders/OrderBoard";
export default function OperationsForm(props: BoardProps) {
  return (
    <div className="stack">
      <OrderBoard {...props} />
      <Notifications />
      <DispatchView />
    </div>
  );
}
