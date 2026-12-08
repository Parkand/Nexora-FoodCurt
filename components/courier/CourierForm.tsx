import OrderBoard, { type BoardProps } from "../orders/OrderBoard";
export default function CourierForm(props: BoardProps) {
  return <OrderBoard {...props} />;
}
