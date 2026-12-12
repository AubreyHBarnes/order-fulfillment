/**
 * Type Definitions
 * File: src/types/index.ts
 *
 * Shared TypeScript types for the GroceryFulfillmentApp
 */

import type { Models } from 'appwrite';
import type { ItemIssue } from '../utils/orderItems';

// ============================================================
// PRODUCT TYPES
// ============================================================

/**
 * Product from the Products collection
 * Extends Appwrite's Document type for proper SDK integration
 */
export interface Product extends Models.Document {
  name: string;
  price: number;
  category: string;
  unit: string;
  inStock: boolean;
  aisle?: string;
  barcode?: string;
  description?: string;
  imageURL?: string;
  // Unsplash credit for imageURL, shown behind the image's info badge
  imagePhotographer?: string;
  imagePhotographerUrl?: string;
  imageUnsplashId?: string;
}

// ============================================================
// ORDER TYPES
// ============================================================

/**
 * Order status throughout its lifecycle
 *
 * WHY THESE SPECIFIC STATUSES?
 * - pending: Order just created, waiting for shopper assignment
 * - assigned: Shopper has been assigned to the order
 * - shopping: Shopper is actively shopping for items
 * - ready_for_pickup: Order is ready for customer pickup (pickup orders only)
 * - completed: Order delivered/picked up successfully
 * - cancelled: Order was cancelled by customer or system
 */
export type OrderStatus =
  | 'pending'
  | 'assigned'
  | 'shopping'
  | 'ready_for_pickup'
  | 'out_for_delivery'
  | 'completed'
  | 'cancelled';

/**
 * Fulfillment type for the order
 *
 * WHY SEPARATE TYPE?
 * - Clear distinction between delivery and pickup flows
 * - Type safety prevents typos
 * - Easy to extend (e.g., 'curbside' in future)
 */
export type FulfillmentType = 'delivery' | 'pickup';

/**
 * Order document from the Orders collection
 * Extends Appwrite's Document type for proper SDK integration
 *
 * WHY items as JSON string?
 * - Appwrite doesn't support nested arrays of objects natively
 * - JSON string allows storing complex cart data
 * - Parsed on read with JSON.parse()
 */
export interface Order extends Models.Document {
  customerID: string;
  shopperID: string;
  status: OrderStatus;
  items: string; // Compact format: "productId:quantity,productId:quantity,..."
  totalAmount: number;
  deliveryAddress: string; // For pickup orders, prefixed with "PICKUP: "
  deliveryNotes?: string;
  autoAssigned: boolean;
  priority: number;
  orderDate: string;
  scheduledReadyTime: string; // ISO timestamp - when order should be ready
  pickedItems: string; // Format: "productId:pickedQty,..." (empty = none picked)
  // Reserved on the Appwrite schema since the project's early scaffolding,
  // unused until the rush-order interrupt feature: when a busy shopper's
  // order is bumped to make room for a rush order, the auto-assignment
  // Function's release() helper (functions/auto-assignment/src/main.js)
  // stamps these on the bumped order as it's released back to pending.
  // null/undefined on every order that was never interrupted.
  interruptedAt?: string | null;
  interruptReason?: string | null;
  // Stamped once by reportLocation (functions/auto-assignment) when a customer sharing their
  // location is about 90s from the lot: the shopper-visible gather alert. A timestamp only, no
  // location (the trip itself stays owner-only). null/undefined until/unless the alert fires.
  gatherAlertAt?: string | null;
  // Customer tapped the manual "I'm on my way" (no location shared). Heads-up only; never fires the gather alert.
  onMyWayAt?: string | null;
  // Format: "productId:oos,productId:sub:subProductId:pending|approved|rejected,..."
  // (empty = no issues). See src/utils/orderItems.ts for parse/format helpers.
  itemIssues?: string;
}

/**
 * Pickup location for store pickup orders
 *
 * WHY THIS STRUCTURE?
 * - id: Unique identifier for the location
 * - name: Display name (e.g., "Main Store")
 * - address: Full address for customer reference
 * - Simple structure, easy to extend with hours, phone, etc.
 */
export interface PickupLocation {
  id: string;
  name: string;
  address: string;
}

/**
 * A selectable pickup time slot
 * id and startTime are both the slot's ISO timestamp, kept separate
 * because id is used as a React key / selection value while startTime
 * is what gets stored on the order.
 */
export interface PickupTimeSlot {
  id: string;
  label: string;
  startTime: string;
}

/**
 * Order service response types
 */
export interface OrderResponse {
  success: boolean;
  data: Order | null;
  error?: string;
}

export interface OrderListResponse {
  success: boolean;
  data: Order[];
  total?: number;
  error?: string;
}

// ============================================================
// CUSTOMER ARRIVAL TYPES
// ============================================================

/**
 * CustomerArrival - Records when a customer arrives for pickup
 *
 * PURPOSE:
 * When a customer has a pickup order that's ready, they drive to the store
 * and tap "I've Arrived" in the app. This creates a CustomerArrival record
 * that notifies store staff to bring the order out.
 *
 * WHY A SEPARATE COLLECTION?
 * We could have added an "arrivalTime" field to the Order, but a separate
 * collection is better because:
 * 1. Separation of concerns - Orders track order data, Arrivals track arrival data
 * 2. Multiple arrivals possible - Customer might leave and come back
 * 3. Audit trail - Can track arrival history without cluttering Order
 * 4. Real-time subscriptions - Easier to subscribe to new arrivals only
 * 5. Different permissions - Staff might need arrival access but not full order access
 *
 * WHY THESE FIELDS?
 * - orderID: Links to the order being picked up
 * - customerID: Who arrived (for verification)
 * - arrivalTime: When they arrived
 * - status: Tracks if staff has acknowledged/completed the handoff
 * - vehicleDescription: Optional - helps staff find the customer
 * - parkingSpot: Optional - specific location info for curbside
 * - notes: Optional - any special instructions
 *
 * WHY THESE FOUR VALUES SPECIFICALLY?
 * Matches the live Appwrite enum exactly (confirmed via the REST schema
 * read documented in docs/DECISIONS.md's "CustomerArrivals status enum
 * drift" entry) - this type used to include 'acknowledged', which the
 * live enum has never had. The app only ever writes 'waiting' (on
 * arrival) and 'completed' (on hand-off) today - 'notified'/'in_progress'
 * exist on the schema for a future staff-acknowledgment step but have no
 * writer yet, same "flagged, not built" status as the other deferred
 * arrival-flow gaps in DECISIONS.md.
 */
export type ArrivalStatus = 'waiting' | 'notified' | 'in_progress' | 'completed';

/**
 * WHY arrivedAt/notifiedShopperAt, and parkingSpot as a number?
 * These match the live Appwrite CustomerArrivals schema, which drifted
 * from an earlier `arrivalTime`/string-`parkingSpot` version of this
 * type (same class of drift documented in docs/DECISIONS.md's
 * "Appwrite schema drift" entry - the console-configured schema is the
 * source of truth, so the code was changed to match it, not the other
 * way around). `notifiedShopperAt` has no separate write path yet -
 * recordArrival() sets it equal to `arrivedAt`, since notifying staff
 * is synchronous with recording the arrival in this app today.
 */
export interface CustomerArrival extends Models.Document {
  orderID: string;
  customerID: string;
  arrivedAt: string;
  notifiedShopperAt: string;
  status: ArrivalStatus;
  vehicleDescription?: string;
  parkingSpot?: number;
  notes?: string;
  /**
   * The shopper who most recently declined ArrivalNotificationModal for
   * this arrival, if any - lets the auto-assignment Function's
   * reassignStuckArrival() exclude them from the next idle-shopper
   * search. Without this, a shopper who declines while otherwise idle
   * (isAvailable stays true - decline isn't a full "go unavailable," see
   * docs/DECISIONS.md's arrival hand-off entry) could immediately get
   * the same arrival handed straight back to them. Only remembers the
   * single most recent decliner, not a full history - if a second
   * shopper also declines, the first becomes eligible again; a
   * deliberate scope limit, not an oversight, for a case unlikely to
   * chain more than once in practice.
   */
  declinedByShopperID?: string;
}

/**
 * Data required to create a new arrival notification
 *
 * WHY SEPARATE FROM CustomerArrival?
 * Same pattern as CreateOrderData - we don't want to accidentally
 * include Appwrite document fields ($id, $createdAt) when creating.
 * This type only includes the fields WE provide, not system fields.
 *
 * WHY parkingSpot: string HERE BUT number ON CustomerArrival?
 * The UI (ArrivalNotificationCard) still collects free text ("Spot 5",
 * "Near entrance") - recordArrival() best-effort extracts a number for
 * the schema's required integer field and preserves the original text
 * in `notes`, so nothing the customer typed is lost even though the
 * stored parkingSpot is numeric-only.
 */
export interface CreateArrivalData {
  orderID: string;
  customerID: string;
  arrivedAt: string;
  status: ArrivalStatus;
  vehicleDescription?: string;
  parkingSpot?: string;
  notes?: string;
}

/**
 * Service response types for arrival operations
 *
 * WHY CONSISTENT RESPONSE PATTERN?
 * All our services return { success, data, error } format. This:
 * 1. Makes error handling predictable across the app
 * 2. Allows UI to check success before using data
 * 3. Provides user-friendly error messages
 * 4. TypeScript can narrow the type based on success value
 */
export interface ArrivalResponse {
  success: boolean;
  data: CustomerArrival | null;
  error?: string;
}

export interface ArrivalListResponse {
  success: boolean;
  data: CustomerArrival[];
  error?: string;
}

// ============================================================
// CART TYPES
// ============================================================

/**
 * Cart item extends Product with quantity
 */
export interface CartItem extends Product {
  quantity: number;
}

// ============================================================
// USER TYPES
// ============================================================

/**
 * User role type
 */
export type UserRole = 'customer' | 'shopper';

/**
 * User profile from the Users collection
 * Extends Appwrite's Document type for proper SDK integration
 *
 * WHY customerID AND shopperID?
 * - Appwrite schema requires both fields
 * - customerID is set for customers, empty for shoppers
 * - shopperID is set for shoppers, empty for customers
 * - Allows queries like "find all shoppers" or "find customer by ID"
 */
export interface UserProfile extends Models.Document {
  userID: string;
  role: UserRole;
  firstName: string;
  lastName: string;
  phoneNumber?: string;
  profileImage?: string;
  customerID?: string;
  shopperID?: string;
}

// ============================================================
// AUTH TYPES
// ============================================================

/**
 * Result type for auth operations
 */
export interface AuthResult {
  success: boolean;
  error?: string;
}

/**
 * Profile update data
 */
export interface ProfileUpdateData {
  firstName?: string;
  lastName?: string;
  phoneNumber?: string;
  profileImage?: string;
}

// ============================================================
// SERVICE RESPONSE TYPES
// ============================================================

/**
 * Generic service response type for success cases
 */
export interface ServiceResponse<T> {
  success: true;
  data: T;
  total?: number;
}

/**
 * Service error response type
 */
export interface ServiceErrorResponse {
  success: false;
  error: string;
  data: null | [];
}

/**
 * Union type for all service responses
 */
export type ServiceResult<T> = ServiceResponse<T> | ServiceErrorResponse;

/**
 * Product list response
 */
export interface ProductListResponse {
  success: boolean;
  data: Product[];
  total?: number;
  error?: string;
}

/**
 * Single product response
 */
export interface ProductResponse {
  success: boolean;
  data: Product | null;
  error?: string;
}

/**
 * Categories response
 */
export interface CategoriesResponse {
  success: boolean;
  data: string[];
  error?: string;
}

// ============================================================
// NAVIGATION TYPES
// ============================================================

/**
 * Auth stack navigator param list
 */
export type AuthStackParamList = {
  Login: undefined;
  Register: undefined;
  ForgotPassword: undefined;
  StyleGuide: undefined; // dev only
};

/**
 * Main stack navigator param list
 *
 * WHY Checkout: undefined?
 * - Checkout doesn't need params (uses CartContext)
 * - Cart data already available through context
 *
 * WHY OrderConfirmation needs orderId?
 * - Displays order details after creation
 * - Navigation.replace prevents going back (cart is cleared)
 */
export type MainStackParamList = {
  CustomerHome: undefined;
  Cart: undefined;
  Checkout: undefined;
  OrderConfirmation: { orderId: string };
  ProductDetail: { product: Product };
  OrderTracking: { orderId: string };
  Orders: undefined;
  OrderDetail: { orderId: string };
  Profile: undefined;
  TestConnection: undefined;
  StyleGuide: undefined; // dev only
};

/**
 * Root stack param list (combines auth and main)
 */
export type RootStackParamList = AuthStackParamList & MainStackParamList;

// ============================================================
// CONTEXT TYPES
// ============================================================

/**
 * Auth context type
 */
export interface AuthContextType {
  user: Models.User<Models.Preferences> | null;
  userProfile: UserProfile | null;
  loading: boolean;
  error: string | null;
  register: (
    email: string,
    password: string,
    firstName: string,
    lastName: string,
    role: UserRole
  ) => Promise<AuthResult>;
  login: (email: string, password: string) => Promise<AuthResult>;
  logout: () => Promise<AuthResult>;
  updateProfile: (updates: ProfileUpdateData) => Promise<AuthResult>;
  resetPassword: (email: string) => Promise<AuthResult>;
  isCustomer: boolean;
  isShopper: boolean;
}

/**
 * Cart context type
 */
export interface CartContextType {
  cartItems: CartItem[];
  loading: boolean;
  addToCart: (product: Product, quantity?: number) => void;
  removeFromCart: (productId: string) => void;
  updateQuantity: (productId: string, newQuantity: number) => void;
  clearCart: () => Promise<void>;
  getCartTotal: () => number;
  getItemCount: () => number;
  isInCart: (productId: string) => boolean;
  getCartItem: (productId: string) => CartItem | undefined;
}

// ============================================================
// COMPONENT PROP TYPES
// ============================================================

/**
 * ProductCard component props
 */
export interface ProductCardProps {
  product: Product;
  onPress?: (product: Product) => void;
}

/**
 * CartItemCard component props
 *
 * WHY separate from ProductCardProps?
 * - Different responsibilities: ProductCard shows product info, CartItemCard manages quantity
 * - CartItemCard needs quantity controls (+/-), ProductCard doesn't
 * - Follows Interface Segregation Principle - interfaces should be specific to use case
 */
export interface CartItemCardProps {
  item: CartItem;
  onQuantityChange: (productId: string, newQuantity: number) => void;
  onRemove: (productId: string) => void;
}

/**
 * CartSummary component props
 *
 * WHY pass values instead of letting component calculate?
 * - Single source of truth (CartContext does calculations)
 * - Component stays pure/presentational (easier to test)
 * - Allows reuse in different contexts (e.g., order confirmation)
 */
export interface CartSummaryProps {
  itemCount: number;
  subtotal: number;
  onCheckout: () => void;
}

/**
 * EmptyCart component props
 *
 * WHY have props for empty state?
 * - Allows customization of message and action
 * - Can be reused for different "empty" scenarios
 * - Follows composition pattern
 */
export interface EmptyCartProps {
  onContinueShopping: () => void;
}

/**
 * FulfillmentTypeSelector component props
 *
 * WHY pass value and onChange separately?
 * - Follows controlled component pattern
 * - Parent manages state (single source of truth)
 * - Component is reusable and testable
 */
export interface FulfillmentTypeSelectorProps {
  value: FulfillmentType;
  onChange: (type: FulfillmentType) => void;
}

/**
 * DeliveryAddressForm component props
 *
 * WHY pass individual fields instead of an object?
 * - More explicit about what fields are needed
 * - Easier to type and validate
 * - Better alignment with React's useState pattern
 */
export interface DeliveryAddressFormProps {
  streetAddress: string;
  onStreetAddressChange: (value: string) => void;
  aptSuite: string;
  onAptSuiteChange: (value: string) => void;
  city: string;
  onCityChange: (value: string) => void;
  state: string;
  onStateChange: (value: string) => void;
  zipCode: string;
  onZipCodeChange: (value: string) => void;
  deliveryNotes: string;
  onDeliveryNotesChange: (value: string) => void;
}

/**
 * PickupLocationSelector component props
 *
 * WHY pass locations array?
 * - Allows parent to control available locations
 * - Easy to filter/sort locations externally
 * - Component stays pure/presentational
 */
export interface PickupLocationSelectorProps {
  locations: PickupLocation[];
  selectedLocationId: string;
  onLocationSelect: (locationId: string) => void;
}

/**
 * TimeSlotSelector component props
 */
export interface TimeSlotSelectorProps {
  slots: PickupTimeSlot[];
  selectedSlotId: string;
  onSlotSelect: (slotId: string) => void;
}

/**
 * RushOrderToggle component props
 *
 * WHY value/onChange PATTERN?
 * - Matches FulfillmentTypeSelectorProps - same controlled component pattern
 * - Parent (CheckoutScreen) owns the isRush state
 */
export interface RushOrderToggleProps {
  isRush: boolean;
  onChange: (isRush: boolean) => void;
}

/**
 * OrderSummaryCard component props
 *
 * WHY pass cartItems instead of just totals?
 * - Displays itemized list of cart contents
 * - Shows quantity and price per item
 * - More detailed than CartSummary
 */
export interface OrderSummaryCardProps {
  cartItems: CartItem[];
  subtotal: number;
}

/**
 * OrderCard component props
 *
 * WHY pass order and onPress?
 * - Displays order summary in list
 * - onPress navigates to order detail
 */
export interface OrderCardProps {
  order: Order;
  onPress: (order: Order) => void;
}

/**
 * OrderStatusBadge component props
 *
 * WHY just status?
 * - Simple visual indicator component
 * - Maps status to color and label
 */
export interface OrderStatusBadgeProps {
  status: OrderStatus;
}

/**
 * OrderTimeline component props
 *
 * WHY pass full order?
 * - Needs status, order date, and potentially shopper info
 * - Timeline shows progression through statuses
 */
export interface OrderTimelineProps {
  order: Order;
}

/**
 * SubstitutionApprovalCard component props
 *
 * WHY PASS BOTH PRODUCTS RATHER THAN JUST IDs?
 * - Parallels ArrivalNotificationCard's pattern of self-contained props -
 *   OrderDetailScreen already fetches both products via getProductById
 *   before rendering the card, same as it does for other order data
 */
export interface SubstitutionApprovalCardProps {
  originalProduct: Product | null;
  substituteProduct: Product | null;
  onApprove: () => void;
  onReject: () => void;
  loading?: boolean;
}

// ============================================================
// SHOPPER TYPES
// ============================================================

/**
 * Shopper availability status
 *
 * WHY ONLY TWO STATUSES?
 * - Simple binary choice: working or not
 * - Easy for shoppers to understand and toggle
 * - Clear for assignment system (only assign to 'available' shoppers)
 *
 * ALTERNATIVE CONSIDERED:
 * Could have 'busy', 'on_break', 'offline' etc., but:
 * - Adds complexity without much benefit for MVP
 * - Shoppers just need to say "I'm ready for tasks" or "I'm not"
 * - Can extend later if needed
 */
export type ShopperAvailability = 'available' | 'unavailable';

/**
 * Shopper status record from the ShopperStatus collection
 *
 * PURPOSE:
 * Tracks whether a shopper is available for task assignment.
 * This is separate from the User profile because:
 * 1. Status changes frequently (multiple times per shift)
 * 2. Profile data is relatively static (name, phone, etc.)
 * 3. Allows real-time subscriptions to status changes only
 * 4. Different access patterns (status queried often for assignment)
 *
 * WHY THESE FIELDS?
 * - shopperID: Links to the user's account
 * - isAvailable: Boolean availability (true = available for tasks)
 * - currentOrderId: If assigned to an order, which one (empty string if none)
 * - location: Store location the shopper is working at
 * - maxConcurrentOrders: How many orders this shopper can handle at once
 * - lastActiveTimeStamp: When the shopper was last active
 */
export interface ShopperStatus extends Models.Document {
  shopperID: string;
  isAvailable: boolean;
  currentOrderId: string;
  location: string;
  maxConcurrentOrders: number;
  lastActiveTimeStamp: string;
}

/**
 * Data for creating/updating shopper status
 */
export interface UpdateShopperStatusData {
  isAvailable?: boolean;
  currentOrderId?: string;
  location?: string;
  maxConcurrentOrders?: number;
  lastActiveTimeStamp?: string;
}

/**
 * Service response for shopper status operations
 */
export interface ShopperStatusResponse {
  success: boolean;
  data: ShopperStatus | null;
  error?: string;
}

// ============================================================
// SHOPPER DASHBOARD TYPES
// ============================================================

/**
 * Summary data for the shopper dashboard
 *
 * WHY A SEPARATE TYPE?
 * The dashboard needs aggregated counts from multiple sources:
 * - Available tasks count (orders needing shoppers)
 * - Assigned deliveries count (orders ready for delivery)
 * - Customer check-ins count (arrivals waiting)
 *
 * This type represents the data the dashboard displays,
 * not the raw database records. It's a "view model" pattern.
 */
export interface ShopperDashboardData {
  availableTasksCount: number;
  assignedDeliveriesCount: number;
  customerCheckInsCount: number;
}

/**
 * Task card display data
 *
 * WHY NOT JUST USE Order?
 * The task card shows a specific subset of order data plus
 * some computed/derived fields. This type:
 * 1. Documents exactly what the card needs
 * 2. Allows transformation from Order to display format
 * 3. Could include data from multiple sources in future
 */
export interface TaskCardData {
  orderId: string;
  shortOrderId: string;
  itemCount: number;
  uniqueItemCount: number;
  pickedItemCount: number;
  customerName: string;
  shopperName: string;
  fulfillmentType: 'pickup' | 'delivery';
  dueTime?: string;
  status: OrderStatus;
  isRush: boolean;
}

// ============================================================
// SHOPPER NAVIGATION TYPES
// ============================================================

/**
 * Shopper stack navigator param list
 *
 * WHY SEPARATE FROM MainStackParamList?
 * - Shoppers and customers have different screens
 * - Different navigation flows
 * - Clearer separation of concerns
 * - Easier to reason about each user type's journey
 *
 * SCREEN PURPOSES:
 * - ShopperHome: Main dashboard (status, current task, quick links)
 * - AvailableTasks: List of orders needing shoppers
 * - DropOffs: Orders ready for delivery
 * - CustomerCheckIns: Customers waiting for pickup
 * - TaskDetail: Details of a specific order/task
 * - ShopperSettings: Shopper preferences
 */
export type ShopperStackParamList = {
  ShopperHome: undefined;
  AvailableTasks: undefined;
  DropOffs: undefined;
  CustomerCheckIns: undefined;
  TaskDetail: { orderId: string };
  Shopping: { orderId: string };
  OrderCompletion: { orderId: string };
  ShopperSettings: undefined;
  StyleGuide: undefined; // dev only
};

// ============================================================
// SHOPPER COMPONENT PROPS
// ============================================================

/**
 * ShopperStatusDropdown component props
 *
 * WHY CONTROLLED COMPONENT PATTERN?
 * - Parent owns the state (single source of truth)
 * - Component is pure/presentational
 * - Easy to test in isolation
 * - Follows React best practices
 */
export interface ShopperStatusDropdownProps {
  status: ShopperAvailability;
  onStatusChange: (status: ShopperAvailability) => void;
  loading?: boolean;
  disabled?: boolean;
}

/**
 * CurrentTaskCard component props
 *
 * WHY task CAN BE null?
 * - Shopper might not have an assigned task
 * - Component handles both states (has task / no task)
 * - Single component, two visual states
 */
export interface CurrentTaskCardProps {
  task: TaskCardData | null;
  onPress?: (task: TaskCardData) => void;
}

/**
 * NewAssignmentModal component props
 *
 * WHY task CAN BE null?
 * - Mirrors CurrentTaskCardProps - lets the modal's `visible` prop and
 *   `task` prop change on separate renders without a flash of empty
 *   content (visible flips true a tick after task is set, both flip
 *   false together on dismiss).
 */
export interface NewAssignmentModalProps {
  visible: boolean;
  task: TaskCardData | null;
  onAccept: () => void;
  onDecline: () => void;
  declineLoading?: boolean;
}

/**
 * OrderInterruptedModal component props
 *
 * WHY order CAN BE null?
 * - Mirrors NewAssignmentModalProps - visible and order both flip
 *   together (see ShopperAssignmentContext), never independently.
 */
export interface OrderInterruptedModalProps {
  visible: boolean;
  order: Order | null;
  onDismiss: () => void;
}

/**
 * OrderClaimedModal component props
 *
 * WHY releasedShortOrderId DOUBLES AS THE CLAIM/SWAP SWITCH?
 * - A swap is exactly a claim that also released an order - there's no
 *   swap without one, so a separate mode flag could only ever disagree
 *   with it.
 */
export interface OrderClaimedModalProps {
  visible: boolean;
  shortOrderId: string;
  releasedShortOrderId?: string;
  onContinue: () => void;
}

/**
 * UrgentOrderToast component props
 *
 * WHY A SEPARATE, LIGHTER COMPONENT FROM OrderInterruptedModal?
 * - This is a non-blocking notice ("a more urgent order just came in"),
 *   not an event that already happened to the shopper's own order -
 *   a modal the shopper must dismiss would overstate how urgent this is
 * - dueTime is a pre-formatted string (not a raw Order) since the toast
 *   only ever needs the one detail, not the full order
 */
export interface UrgentOrderToastProps {
  visible: boolean;
  dueTime: string | null;
  onDismiss: () => void;
}

/**
 * OrderReadyToast component props
 *
 * WHY THE CUSTOMER-SIDE MIRROR OF UrgentOrderToastProps?
 * - Same non-blocking Snackbar treatment, but for "your order is ready"
 *   instead of "a more urgent order arrived" - different audience,
 *   different message, so a separate (if structurally similar) props
 *   shape rather than overloading one type for both
 * - onView navigates straight to the order's detail screen, since
 *   unlike the shopper toast (which just needs a Dismiss), there's an
 *   obvious next action here worth surfacing directly
 */
export interface OrderReadyToastProps {
  visible: boolean;
  shortOrderId: string | null;
  onDismiss: () => void;
  onView: () => void;
}

/**
 * Enough info to render ArrivalNotificationModal - resolved by
 * ShopperAssignmentContext from a CustomerArrival + its order + the
 * customer's profile, the same enrichment shape checkNewAssignment
 * already does for NewAssignmentModal's task data.
 */
export interface ArrivalNotificationData {
  arrivalId: string;
  orderId: string;
  customerName: string;
  shortOrderId: string;
  vehicleDescription?: string;
  notes?: string;
  /** When this shopper was notified; the hand-off times out 60 s later. */
  notifiedShopperAt: string;
}

/**
 * ArrivalNotificationModal component props
 *
 * WHY A MODAL HERE, NOT A TOAST (reversing the original build of this
 * feature)?
 * A customer arrival is addressed to *one specific shopper* - whoever
 * shopped the order (Order.shopperID) - not store-wide the way Customer
 * Check-ins' queue itself is. That's a deliberate correction: an
 * arrival was initially treated the same as an unclaimed order (shared
 * queue, non-blocking toast), but it's actually the same shape as an
 * assignment - one shopper, needs an explicit accept/decline, with a
 * consequence for not responding. See docs/DECISIONS.md's arrival
 * hand-off entry for the full design (the timeout-and-reassignment
 * mechanism this modal's onDecline path feeds into).
 *
 * WHY MIRROR NewAssignmentModalProps' shape (visible + one data object +
 * onAccept/onDecline/declineLoading) INSTEAD OF REUSING IT DIRECTLY?
 * Different domain object (an arrival, not a task), different wording
 * ("Hand Off Order" vs "Start Order"), and TaskCardData carries fields
 * (pickedItemCount, fulfillmentType, isRush, status) that don't apply
 * here - matches this codebase's existing convention of one
 * purpose-built component per notification type rather than one
 * generic modal overloaded for every case.
 *
 * WHY DOES onDecline READ AS "Unavailable" (SAME AS NewAssignmentModal),
 * NOT A SOFTER "NOT ME"?
 * Matches this app's existing precedent exactly: NewAssignmentModal's
 * decline button is already labeled "Unavailable" and already marks the
 * shopper unavailable, not just a no-penalty pass. Declining an arrival
 * hand-off does the same - it's the same "I'm not the one to do this
 * right now" signal, and this codebase already treats that as going
 * unavailable rather than inventing a separate, softer decline concept.
 */
export interface ArrivalNotificationModalProps {
  visible: boolean;
  arrival: ArrivalNotificationData | null;
  onAccept: () => void;
  onDecline: () => void;
  declineLoading?: boolean;
  /** The arrival was deleted, completed, or reassigned while the modal was up: show a notice instead of the actions. */
  unavailable?: boolean;
  onDismissUnavailable?: () => void;
  /** Called once the countdown reaches zero, and every 10 s after while still shown. */
  onTimeout?: () => void;
}

/**
 * QuickLinkCard component props
 *
 * WHY GENERIC DESIGN?
 * Same component used for all three quick links:
 * - Pick Tasks
 * - Drop Offs
 * - Customer Check-ins
 *
 * Benefits:
 * - Consistent visual design
 * - Single component to maintain
 * - Easy to add more links later
 */
export interface QuickLinkCardProps {
  title: string;
  count: number;
  icon: string;
  onPress: () => void;
  subtitle?: string;
}

/**
 * ItemChecklistItem component props
 *
 * WHY product CAN BE null?
 * - Mirrors the existing OrderItem pattern in TaskDetailScreen - a
 *   product lookup can fail while the item still needs to render
 */
export interface ItemChecklistItemProps {
  product: Product | null;
  productId: string;
  orderedQty: number;
  pickedQty: number;
  issue: ItemIssue | null;
  onMarkFound: () => void;
  onOpenDetail: () => void;
  onMarkOutOfStock: () => void;
  onSubstitute: () => void;
}

/**
 * SubstitutionPickerModal component props
 *
 * WHY onSelect(product) INSTEAD OF onSelect(productId)?
 * - The caller (ShoppingScreen) needs the substitute's name/price
 *   immediately for the checklist row, not just its id
 */
export interface SubstitutionPickerModalProps {
  visible: boolean;
  originalProduct: Product | null;
  onSelect: (product: Product) => void;
  onCancel: () => void;
}

/**
 * CompletionSummary component props
 */
export interface CompletionSummaryProps {
  foundCount: number;
  outOfStockCount: number;
  substitutedCount: number;
  totalCount: number;
}

// ============================================================
// APPWRITE CONFIG TYPES
// ============================================================

/**
 * Appwrite configuration object type
 */
export interface AppwriteConfig {
  databaseId: string;
  usersCollectionId: string;
  productsCollectionId: string;
  ordersCollectionId: string;
  shopperStatusCollectionId: string;
  customerArrivalsCollectionId: string;
  orderQueueCollectionId: string;
  orderMessagesCollectionId: string;
}
