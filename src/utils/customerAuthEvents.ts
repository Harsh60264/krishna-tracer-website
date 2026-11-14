export const CUSTOMER_AUTH_CHANGE_EVENT = 'customer-auth-change';

export function notifyCustomerAuthChange(authenticated: boolean): void {
  window.dispatchEvent(new CustomEvent<boolean>(CUSTOMER_AUTH_CHANGE_EVENT, { detail: authenticated }));
}

export function getCustomerAuthChange(event: Event): boolean | null {
  return event instanceof CustomEvent && typeof event.detail === 'boolean'
    ? event.detail
    : null;
}
