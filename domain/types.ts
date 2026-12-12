export type Role =
  | "service"
  | "manager"
  | "operations"
  | "stall"
  | "courier"
  | "finance"
  | "hygiene"
  | "tower"
  | "customer";
export type Actor = {
  id: string;
  name: string;
  role: Role;
  stall?: string;
  decide?: boolean;
  avatar?:string;
  email?:string;
  bio?:string;
  firstName?:string;lastName?:string;contactPhone?:string;
  phone?: string;
  managedStaff?: boolean;
  disabledAt?: string;
};
export type Stall = {
  slot?: number;
  logo?: string;
  active?: boolean;
  archivedAt?: string;
  category?: string;
  operator?: string;
  contactName?: string;
  startedOn?: string;
  endedOn?: string;
  profileVersion?: number;
  id: string;
  name: string;
  phone: string;
  members: {
    start: string;
    end: string | null;
    call: boolean;
    delivery: boolean;
  }[];
  until?: string;
  notes: {
    at: string;
    by: string;
    reason: string;
    score?: number;
    loss?: number;
  }[];
};
export type Dish = {
  id: string;
  stall: string;
  title: string;
  description: string;
  category: string;
  price: number;
  minutes: number;
  image: string;
  images?: string[];
  available: boolean;
};
export type Line = Pick<Dish, "id" | "stall" | "title" | "price"> & {
  qty: number;
  minutes?: number;
};
export type Ticket = {
  stall: string;
  version: number;
  lines: Line[];
  state: "review" | "accepted" | "rejected" | "cooking" | "ready";
  promise?: string;
  started?: string;
  readyAt?: string;
};
export type Payment = "gateway" | "transfer" | "terminal" | "cashier";
export type DeliveryPoint = { lat: number; lng: number };
export function isDeliveryPoint(value: unknown): value is DeliveryPoint {
  if (!value || typeof value !== "object") return false;
  const { lat, lng } = value as Partial<DeliveryPoint>;
  return typeof lat === "number" && Math.abs(lat) <= 90 &&
    typeof lng === "number" && Math.abs(lng) <= 180;
}
export type Order = {
  trackingCode?: string;
  id: string;
  code: string;
  token: string;
  customer: string;
  phone: string;
  address: string;
  deliveryPoint?: DeliveryPoint;
  zone: string;
  mode: "pickup" | "delivery";
  created: string;
  rev: number;
  method: Payment;
  kioskDeviceId?: string;
  paid: boolean;
  paidAmount: number;
  counterTender?: "cash" | "card";
  payRef?: string;
  formal: boolean;
  restricted: boolean;
  noDispatch?: boolean;
  quoteUntil: string | null;
  fee: number;
  total: number;
  tickets: Ticket[];
  hold: string;
  due?: string;
  dispatch:
    | "waiting"
    | "queued"
    | "assigned"
    | "route"
    | "delivered"
    | "returned"
    | "unclaimed"
    | "cancelled";
  driver?: string;
  refund?: { amount: number; state: "pending" | "done"; ref?: string };
  statusReason?: string;
  staffRating?: { score: number; by: string; name: string; at: string };
  audit: { at: string; by: string; action: string; note: string }[];
};
export type Command = {
  action: string;
  stall?: string;
  note?: string;
  reference?: string;
  score?: number;
  minutes?: number;
  amount?: number;
  counterTender?: "cash" | "card";
  consent?: boolean;
  lines?: { id: string; qty: number }[];
  driver?: string;
};
export type Settings = {
  zones: { name: string; fee: number }[];
  seconds: number;
  tries: number;
  sms: number;
  threshold: number;
  capacity: number;
};
export type Formula = {
  id: string;
  name: string;
  description?: string;
  expression: string;
  kind: "variable" | "cashier" | "standby";
  from: string;
  members: string[];
  status: "draft" | "approved";
  author: string;
  approvedBy?: string;
  published?: string;
};
