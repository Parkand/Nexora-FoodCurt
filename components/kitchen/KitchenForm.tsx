import OrderBoard, { type BoardProps } from "../orders/OrderBoard";
export default function KitchenForm(props: BoardProps) {
  return <OrderBoard {...props} kitchenCards />;
}
