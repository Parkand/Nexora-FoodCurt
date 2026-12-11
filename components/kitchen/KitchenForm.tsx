import KitchenQueue from "./KitchenQueue";
import type { BoardProps } from "../orders/OrderBoard";
export default function KitchenForm(props: BoardProps) {
  return <KitchenQueue {...props} />;
}
