import type { PhoneOrderError } from "@/lib/data-access/manager-phone-orders";

/**
 * What the operator sees for each way this can fail. Every message names the
 * thing to change, because it is read aloud-adjacent: someone is on the line
 * while it is on screen. Shared by the website and the Manager app's API.
 */
export const PHONE_ORDER_MESSAGES: Record<PhoneOrderError, string> = {
  not_migrated:
    "This database can't record who took a phone order (migration 0029). Orders are refused rather than logged anonymously.",
  invalid_phone: "That isn't a usable mobile number.",
  restaurant_not_found: "That restaurant isn't available.",
  restaurant_closed: "That kitchen is closed right now — it can't take the order.",
  empty_cart: "Add at least one dish.",
  invalid_items:
    "A dish is no longer on the menu or has sold out. Reload the menu and check with the caller.",
  item_not_now:
    "A dish isn't served at this time or on this day. Remove it and check with the caller.",
  out_of_stock:
    "A dish doesn't have enough stock left for that quantity. Lower it or pick another dish.",
  needs_options:
    "A dish needs a size or add-on chosen, which phone orders can't do yet. Remove it, or ask the caller to order it in the app.",
  too_many_items: "That's too many separate dishes for one order.",
  account_failed: "Could not set up an account for that number. Try again.",
  cod_not_accepted:
    "Cash on delivery is off for that shop. A phone order can only be paid in cash, so it has to be placed in the app.",
  cod_over_limit:
    "This order is over the cash limit. Remove some items, or ask the caller to order in the app and pay online.",
  instructions_too_long: "That note is too long — keep it under 300 characters.",
  address_required: "Take the delivery address.",
  address_unpinned: "Put the pin on the caller's address on the map, so we can check we deliver there.",
  outside_area: "That address is outside the delivery area.",
  below_minimum: "This order is under the smallest order we take. Add more food.",
  account_restricted: "Deligro has stopped this account from ordering. The order can't be placed for it.",
  order_in_progress: "This order is still being saved. Wait a few seconds, then check the Orders list.",
  order_not_created: "The order didn't save. Nothing was charged — try again.",
};
