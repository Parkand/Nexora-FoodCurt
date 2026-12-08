import OrderBoard, { type BoardProps } from "../orders/OrderBoard";
export default function TrackingForm(props: BoardProps) {
  return <OrderBoard {...props} />;
}
