import { SafeImage } from './SafeImage';
import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, Plus, Search, Trash2 } from 'lucide-react';
import type { FulfilmentStatus, PaymentStatus, Product, StoreOrder } from '../types';

const fulfilmentStatuses: FulfilmentStatus[] = ['New', 'Processing', 'Packed', 'Shipped', 'Out for delivery', 'Delivered', 'Cancelled'];
const paymentStatuses: PaymentStatus[] = ['PENDING', 'PAID', 'FAILED', 'CANCELLED', 'REFUNDED', 'PARTIALLY_REFUNDED'];

interface AdminOrdersProps {
  products: Product[];
  defaultDeliveryCharge: number;
}

interface WhatsAppOrderDraft {
  fullName: string;
  mobile: string;
  email: string;
  address: string;
  landmark: string;
  pinCode: string;
  city: string;
  state: string;
  deliveryCharge: string;
  paymentStatus: 'PENDING' | 'PAID';
  confirmed: boolean;
  items: Array<{ productId: string; variantId: string; quantity: string }>;
}

function money(value: number) {
  return `₹${value.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

function paymentMethodLabel(order: StoreOrder) {
  return order.paymentMethod || (order.source === 'WhatsApp' ? 'Not recorded' : 'Cashfree');
}

function createOrderDraft(deliveryCharge: number): WhatsAppOrderDraft {
  return {
    fullName: '',
    mobile: '',
    email: '',
    address: '',
    landmark: '',
    pinCode: '',
    city: '',
    state: '',
    deliveryCharge: String(deliveryCharge),
    paymentStatus: 'PENDING',
    confirmed: false,
    items: [{ productId: '', variantId: '', quantity: '1' }],
  };
}

export function AdminOrders({ products, defaultDeliveryCharge }: AdminOrdersProps) {
  const [orders, setOrders] = useState<StoreOrder[]>([]);
  const [search, setSearch] = useState('');
  const [paymentFilter, setPaymentFilter] = useState('All');
  const [fulfilmentFilter, setFulfilmentFilter] = useState('All');
  const [sourceFilter, setSourceFilter] = useState('All');
  const [selected, setSelected] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, { status: FulfilmentStatus; courier: string; trackingNumber: string; note: string }>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<string | null>(null);
  const [paymentSaving, setPaymentSaving] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [createSaving, setCreateSaving] = useState(false);
  const [newOrder, setNewOrder] = useState<WhatsAppOrderDraft>(() => createOrderDraft(defaultDeliveryCharge));
  const [deliveryChargeTouched, setDeliveryChargeTouched] = useState(false);

  const loadOrders = async () => {
    setLoading(true);
    try {
      const response = await fetch('/api/admin/orders');
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not load orders.');
      const list = data.orders as StoreOrder[];
      setOrders(list);
      setDrafts(Object.fromEntries(list.map((order) => [order.reference, {
        status: order.fulfilmentStatus,
        courier: order.courier || '',
        trackingNumber: order.trackingNumber || '',
        note: '',
      }])));
      setError('');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not load orders.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void loadOrders(); }, []);
  useEffect(() => {
    if (!deliveryChargeTouched) {
      setNewOrder((previous) => ({ ...previous, deliveryCharge: String(defaultDeliveryCharge) }));
    }
  }, [defaultDeliveryCharge, deliveryChargeTouched]);

  const filteredOrders = useMemo(() => orders.filter((order) => {
    const query = search.trim().toLowerCase();
    const matchesText = !query ||
      order.reference.toLowerCase().includes(query) ||
      order.address.fullName.toLowerCase().includes(query) ||
      order.address.mobile.includes(query) ||
      (order.address.email || '').toLowerCase().includes(query);
    return matchesText &&
      (paymentFilter === 'All' || order.paymentStatus === paymentFilter) &&
      (fulfilmentFilter === 'All' || order.fulfilmentStatus === fulfilmentFilter) &&
      (sourceFilter === 'All' || (order.source || 'Website') === sourceFilter);
  }), [orders, search, paymentFilter, fulfilmentFilter, sourceFilter]);

  const updateDraft = (reference: string, updates: Partial<(typeof drafts)[string]>) => {
    setDrafts((previous) => ({
      ...previous,
      [reference]: { ...previous[reference], ...updates },
    }));
  };

  const saveFulfilment = async (reference: string) => {
    const draft = drafts[reference];
    if (!draft) return;
    setSaving(reference);
    setError('');
    try {
      const response = await fetch(`/api/admin/orders/${encodeURIComponent(reference)}/fulfilment`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(draft),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not update fulfilment.');
      setNotice(`Order ${reference} updated.`);
      await loadOrders();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not update fulfilment.');
    } finally {
      setSaving(null);
    }
  };

  const collectCodPayment = async (reference: string) => {
    setPaymentSaving(reference);
    setError('');
    setNotice('');
    try {
      const response = await fetch(`/api/admin/orders/${encodeURIComponent(reference)}/collect-cod`, {
        method: 'POST',
      });
      const data = await response.json() as { error?: string };
      if (!response.ok) throw new Error(data.error || 'Could not record COD collection.');
      setNotice(`Cash on Delivery payment for ${reference} marked as collected.`);
      await loadOrders();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not record COD collection.');
    } finally {
      setPaymentSaving(null);
    }
  };

  const createWhatsAppOrder = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setCreateSaving(true);
    setError('');
    setNotice('');
    try {
      const response = await fetch('/api/admin/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          confirmed: newOrder.confirmed,
          customer: {
            fullName: newOrder.fullName,
            mobile: newOrder.mobile,
            email: newOrder.email,
            address: newOrder.address,
            landmark: newOrder.landmark,
            pinCode: newOrder.pinCode,
            city: newOrder.city,
            state: newOrder.state,
          },
          items: newOrder.items.map((item) => ({
            productId: item.productId,
            ...(item.variantId ? { variantId: item.variantId } : {}),
            quantity: Number(item.quantity),
          })),
          deliveryCharge: Number(newOrder.deliveryCharge),
          paymentStatus: newOrder.paymentStatus,
        }),
      });
      const data = await response.json() as { order?: StoreOrder; error?: string };
      if (!response.ok || !data.order?.reference) throw new Error(data.error || 'Could not add WhatsApp order.');
      setNotice(`WhatsApp order ${data.order.reference} added.`);
      setNewOrder(createOrderDraft(defaultDeliveryCharge));
      setDeliveryChargeTouched(false);
      setCreateOpen(false);
      setSelected(data.order.reference);
      await loadOrders();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not add WhatsApp order.');
    } finally {
      setCreateSaving(false);
    }
  };

  const updateNewOrder = (updates: Partial<WhatsAppOrderDraft>) => {
    setNewOrder((previous) => ({ ...previous, ...updates }));
  };

  return (
    <div className="w-full min-w-0 p-4 sm:p-6 lg:p-8 space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
        <h1 className="font-serif text-2xl sm:text-3xl font-bold text-[#682D42]">Orders</h1>
        <p className="mt-1 text-xs sm:text-sm text-[#352D2F]/70">Payment and delivery status are managed separately.</p>
        </div>
        <button type="button" onClick={() => setCreateOpen((open) => !open)} className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-[#682D42] px-4 text-sm font-semibold text-[#FFF8EE]">
          <Plus className="h-4 w-4" /> Add WhatsApp order
        </button>
      </header>

      {error && <div role="alert" className="flex items-start gap-2 rounded-lg border border-rose-300 bg-rose-50 p-3 text-sm text-rose-800"><AlertCircle className="h-4 w-4 shrink-0" />{error}</div>}
      {notice && <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}

      {createOpen && (
        <form onSubmit={(event) => void createWhatsAppOrder(event)} className="space-y-5 rounded-xl border border-[#B58A42]/40 bg-white/70 p-4 sm:p-6">
          <div>
            <h2 className="font-serif text-xl font-bold text-[#682D42]">Add confirmed WhatsApp order</h2>
            <p className="mt-1 text-xs text-[#352D2F]/70">Prices and totals are calculated from the saved product catalog. Creating an order does not send a WhatsApp message.</p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {([
              ['fullName', 'Customer name', 'text'],
              ['mobile', 'Phone', 'tel'],
              ['email', 'Customer email', 'email'],
              ['address', 'Delivery address', 'text'],
              ['landmark', 'Landmark (optional)', 'text'],
              ['pinCode', 'Indian PIN code', 'text'],
              ['city', 'City', 'text'],
              ['state', 'State', 'text'],
            ] as const).map(([field, label, type]) => (
              <label key={field} className="text-xs font-semibold text-[#682D42]">
                {label}
                <input
                  type={type}
                  required={!['landmark'].includes(field)}
                  maxLength={field === 'email' ? 320 : 250}
                  value={newOrder[field]}
                  onChange={(event) => updateNewOrder({ [field]: event.target.value })}
                  className="mt-1 min-h-10 w-full rounded-lg border border-[#B58A42]/45 bg-white px-3 text-sm font-normal text-[#352D2F]"
                />
              </label>
            ))}
          </div>
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <h3 className="font-serif font-bold text-[#682D42]">Items</h3>
              <button type="button" onClick={() => updateNewOrder({ items: [...newOrder.items, { productId: '', variantId: '', quantity: '1' }] })} className="min-h-9 rounded-lg border border-[#B58A42]/50 px-3 text-xs font-semibold text-[#682D42]">Add item</button>
            </div>
            {newOrder.items.map((item, index) => {
              const product = products.find((candidate) => candidate.id === item.productId);
              const updateItem = (updates: Partial<(typeof item)>) => updateNewOrder({
                items: newOrder.items.map((line, lineIndex) => lineIndex === index ? { ...line, ...updates } : line),
              });
              return (
                <div key={index} className="grid gap-2 rounded-lg border border-[#B58A42]/25 p-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_110px_auto]">
                  <label className="text-xs font-semibold text-[#682D42]">Product
                    <select required value={item.productId} onChange={(event) => updateItem({ productId: event.target.value, variantId: '' })} className="mt-1 min-h-10 w-full rounded-lg border border-[#B58A42]/45 bg-white px-2 text-sm font-normal">
                      <option value="">Select product</option>
                      {products.map((candidate) => <option key={candidate.id} value={candidate.id}>{candidate.name}</option>)}
                    </select>
                  </label>
                  <label className="text-xs font-semibold text-[#682D42]">Option
                    <select value={item.variantId} onChange={(event) => updateItem({ variantId: event.target.value })} disabled={!product?.variants?.length} className="mt-1 min-h-10 w-full rounded-lg border border-[#B58A42]/45 bg-white px-2 text-sm font-normal disabled:bg-stone-100">
                      <option value="">{product?.variants?.length ? 'Select option' : 'No options'}</option>
                      {product?.variants?.map((variant) => <option key={variant.id} value={variant.id}>{variant.label}</option>)}
                    </select>
                  </label>
                  <label className="text-xs font-semibold text-[#682D42]">Quantity
                    <input type="number" min={product?.minimumQuantity || 1} step={product?.quantityStep || 1} required value={item.quantity} onChange={(event) => updateItem({ quantity: event.target.value })} className="mt-1 min-h-10 w-full rounded-lg border border-[#B58A42]/45 bg-white px-2 text-sm font-normal" />
                  </label>
                  <button type="button" aria-label="Remove item" disabled={newOrder.items.length === 1} onClick={() => updateNewOrder({ items: newOrder.items.filter((_, lineIndex) => lineIndex !== index) })} className="mt-5 inline-flex h-10 w-10 items-center justify-center rounded-lg border border-rose-200 text-rose-700 disabled:opacity-40"><Trash2 className="h-4 w-4" /></button>
                </div>
              );
            })}
          </section>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-xs font-semibold text-[#682D42]">Delivery charge (₹)
              <input type="number" min="0" max="100000" step="0.01" required value={newOrder.deliveryCharge} onChange={(event) => { setDeliveryChargeTouched(true); updateNewOrder({ deliveryCharge: event.target.value }); }} className="mt-1 min-h-10 w-full rounded-lg border border-[#B58A42]/45 bg-white px-3 text-sm font-normal" />
            </label>
            <label className="text-xs font-semibold text-[#682D42]">Payment status
              <select value={newOrder.paymentStatus} onChange={(event) => updateNewOrder({ paymentStatus: event.target.value as 'PENDING' | 'PAID' })} className="mt-1 min-h-10 w-full rounded-lg border border-[#B58A42]/45 bg-white px-3 text-sm font-normal">
                <option value="PENDING">Pending</option><option value="PAID">Paid (confirmed by admin)</option>
              </select>
            </label>
          </div>
          <label className="flex items-start gap-2 text-sm text-[#352D2F]">
            <input type="checkbox" required checked={newOrder.confirmed} onChange={(event) => updateNewOrder({ confirmed: event.target.checked })} className="mt-1 accent-[#682D42]" />
            <span>I confirm this order was agreed with the customer on WhatsApp.</span>
          </label>
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={createSaving} className="min-h-10 rounded-lg bg-[#682D42] px-4 text-sm font-semibold text-[#FFF8EE] disabled:opacity-50">{createSaving ? 'Saving…' : 'Save WhatsApp order'}</button>
            <button type="button" onClick={() => setCreateOpen(false)} className="min-h-10 rounded-lg border border-[#B58A42]/50 px-4 text-sm font-semibold text-[#682D42]">Cancel</button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="relative sm:col-span-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#B58A42]" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search reference, customer or phone…" className="min-h-10 w-full rounded-lg border border-[#B58A42]/40 bg-white pl-9 pr-3 text-xs focus:outline-none focus:ring-1 focus:ring-[#682D42]" />
        </label>
        <select value={paymentFilter} onChange={(e) => setPaymentFilter(e.target.value)} className="min-h-10 rounded-lg border border-[#B58A42]/40 bg-white px-3 text-xs text-[#352D2F]">
          <option value="All">All payment statuses</option>
          {paymentStatuses.map((status) => <option key={status} value={status}>{status.replaceAll('_', ' ')}</option>)}
        </select>
        <select value={fulfilmentFilter} onChange={(e) => setFulfilmentFilter(e.target.value)} className="min-h-10 rounded-lg border border-[#B58A42]/40 bg-white px-3 text-xs text-[#352D2F]">
          <option value="All">All fulfilment statuses</option>
          {fulfilmentStatuses.map((status) => <option key={status}>{status}</option>)}
        </select>
        <select value={sourceFilter} onChange={(e) => setSourceFilter(e.target.value)} className="min-h-10 rounded-lg border border-[#B58A42]/40 bg-white px-3 text-xs text-[#352D2F]">
          <option value="All">All order sources</option><option value="Website">Website</option><option value="WhatsApp">WhatsApp</option>
        </select>
      </div>

      {loading ? <p className="py-12 text-center text-sm text-[#682D42]">Loading orders…</p> : filteredOrders.length === 0 ? (
        <p className="rounded-xl border border-dashed border-[#B58A42]/45 p-10 text-center text-sm text-[#352D2F]/70">No orders match these filters.</p>
      ) : (
        <div className="space-y-3">
          {filteredOrders.map((order) => {
            const draft = drafts[order.reference];
            const isSelected = selected === order.reference;
            return (
              <article key={order.reference} className="overflow-hidden rounded-xl border border-[#B58A42]/35 bg-[#FFF8EE]">
                <div className="grid grid-cols-2 gap-3 p-4 text-sm sm:grid-cols-4 lg:grid-cols-7">
                  <div><p className="text-[10px] uppercase tracking-wide text-[#352D2F]/60">Order</p><p className="font-semibold text-[#682D42]">{order.reference}</p></div>
                  <div><p className="text-[10px] uppercase tracking-wide text-[#352D2F]/60">Date</p><p>{new Date(order.createdAt).toLocaleString()}</p></div>
                  <div><p className="text-[10px] uppercase tracking-wide text-[#352D2F]/60">Customer</p><p className="truncate">{order.address.fullName}</p></div>
                  <div><p className="text-[10px] uppercase tracking-wide text-[#352D2F]/60">Source</p><p className="font-semibold">{order.source || 'Website'}</p></div>
                  <div><p className="text-[10px] uppercase tracking-wide text-[#352D2F]/60">Total</p><p className="font-semibold">{money(order.total)}</p></div>
                  <div><p className="text-[10px] uppercase tracking-wide text-[#352D2F]/60">Payment</p><p className="font-semibold">{paymentMethodLabel(order)}</p><p className="text-xs">{order.paymentStatus.replaceAll('_', ' ')}</p></div>
                  <div className="flex items-center justify-between gap-2">
                    <div><p className="text-[10px] uppercase tracking-wide text-[#352D2F]/60">Fulfilment</p><p>{order.fulfilmentStatus}</p></div>
                    <button type="button" onClick={() => setSelected(isSelected ? null : order.reference)} className="min-h-9 rounded-lg border border-[#B58A42]/50 px-3 text-xs font-semibold text-[#682D42] hover:bg-[#F6DCE3]/40">
                      {isSelected ? 'Hide' : 'View Details'}
                    </button>
                  </div>
                </div>
                {isSelected && (
                  <div className="border-t border-[#B58A42]/25 bg-[#F6DCE3]/20 p-4 sm:p-5 space-y-5">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                      <section>
                        <h2 className="font-serif font-bold text-[#682D42]">Purchased item</h2>
                        <div className="mt-2 space-y-3">
                          {(order.items || [{
                            productId: order.productId,
                            variantId: order.variantId,
                            name: order.item.name,
                            variantLabel: order.item.variantLabel,
                            quantity: order.item.quantity,
                            unit: order.item.unit,
                            unitPrice: order.item.unitPrice,
                            regularUnitPrice: order.item.regularUnitPrice,
                            discountAmount: order.item.discountAmount,
                            discountPercent: order.item.discountPercent,
                            image: order.item.image,
                          }]).map((item, index) => (
                            <div key={`${item.productId}:${item.variantId || ''}:${index}`} className="flex gap-3">
                              <SafeImage src={item.image} alt="" className="h-16 w-16 rounded-lg object-cover" />
                              <div className="text-sm">
                                <p className="font-semibold">{item.name}</p>
                                {item.variantLabel && <p>{item.variantLabel}</p>}
                                <p>{item.quantity} {item.unit} × {money(item.unitPrice)}</p>
                                {item.discountAmount ? <p className="text-xs text-[#352D2F]/70">Regular {money(item.regularUnitPrice || item.unitPrice)}; saved {money(item.discountAmount)} / {item.unit}</p> : null}
                              </div>
                            </div>
                          ))}
                        </div>
                        <dl className="mt-3 space-y-1 text-xs">
                          <div className="flex justify-between"><dt>Subtotal</dt><dd>{money(order.subtotal)}</dd></div>
                          <div className="flex justify-between"><dt>Delivery</dt><dd>{money(order.deliveryCharge)}</dd></div>
                          {order.taxAmount > 0 && <div className="flex justify-between"><dt>Tax</dt><dd>{money(order.taxAmount)}</dd></div>}
                          <div className="flex justify-between border-t border-[#B58A42]/30 pt-1 font-bold"><dt>Total</dt><dd>{money(order.total)}</dd></div>
                        </dl>
                      </section>
                      <section>
                        <h2 className="font-serif font-bold text-[#682D42]">Customer &amp; delivery</h2>
                        <p className="mt-1 text-xs">{order.customerUserId ? 'Linked to verified customer account' : 'Customer account links after matching email verification'}</p>
                        <address className="mt-2 whitespace-pre-line text-sm not-italic leading-relaxed">
                          {order.address.fullName}{'\n'}{order.address.mobile}{order.address.email ? `\n${order.address.email}` : ''}{'\n'}{order.address.address}{order.address.landmark ? `\n${order.address.landmark}` : ''}{'\n'}{order.address.city}, {order.address.state} {order.address.pinCode}
                        </address>
                        <p className="mt-3 text-xs">Source: {order.source || 'Website'} · Payment method: {paymentMethodLabel(order)}</p>
                        <p className="mt-1 text-xs">Payment status: {order.paymentStatus.replaceAll('_', ' ')}</p>
                        {order.paymentCollectedAt && <p className="mt-1 text-xs">COD collected {new Date(order.paymentCollectedAt).toLocaleString()}{order.paymentCollectedBy ? ` by ${order.paymentCollectedBy}` : ''}</p>}
                        <p className="mt-3 text-xs">Payment reference: {order.paymentReference || 'Not confirmed'}</p>
                        {order.refundAmount !== undefined && <p className="mt-1 text-xs">Refunded: {money(order.refundAmount)} ({order.paymentStatus.replaceAll('_', ' ')})</p>}
                        {order.inventoryException && <p role="alert" className="mt-2 rounded border border-amber-300 bg-amber-50 p-2 text-xs text-amber-900">{order.inventoryException}</p>}
                      </section>
                    </div>

                    <section className="border-t border-[#B58A42]/25 pt-4">
                      <h2 className="font-serif font-bold text-[#682D42]">Delivery activity</h2>
                      {(order.statusHistory || []).length === 0 ? (
                        <p className="mt-2 text-xs text-[#352D2F]/65">No delivery updates yet.</p>
                      ) : (
                        <ol className="mt-2 space-y-2">
                          {[...(order.statusHistory || [])].reverse().map((entry, index) => (
                            <li key={`${entry.at}-${index}`} className="flex flex-wrap justify-between gap-2 text-xs">
                              <span><strong>{entry.status}</strong>{entry.note ? ` — ${entry.note}` : ''}</span>
                              <time className="text-[#352D2F]/60">{new Date(entry.at).toLocaleString()}</time>
                            </li>
                          ))}
                        </ol>
                      )}
                    </section>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 border-t border-[#B58A42]/25 pt-4">
                      <label className="text-xs font-semibold text-[#682D42]">Fulfilment status
                        <select value={draft?.status || order.fulfilmentStatus} onChange={(e) => updateDraft(order.reference, { status: e.target.value as FulfilmentStatus })} className="mt-1 min-h-10 w-full rounded-lg border border-[#B58A42]/45 bg-white px-2 text-sm">
                          {fulfilmentStatuses.map((status) => <option key={status}>{status}</option>)}
                        </select>
                      </label>
                      <label className="text-xs font-semibold text-[#682D42]">Courier
                        <input value={draft?.courier || ''} onChange={(e) => updateDraft(order.reference, { courier: e.target.value })} className="mt-1 min-h-10 w-full rounded-lg border border-[#B58A42]/45 bg-white px-2 text-sm" />
                      </label>
                      <label className="text-xs font-semibold text-[#682D42]">Tracking number
                        <input value={draft?.trackingNumber || ''} onChange={(e) => updateDraft(order.reference, { trackingNumber: e.target.value })} className="mt-1 min-h-10 w-full rounded-lg border border-[#B58A42]/45 bg-white px-2 text-sm" />
                      </label>
                      <label className="text-xs font-semibold text-[#682D42]">Update note
                        <input value={draft?.note || ''} onChange={(e) => updateDraft(order.reference, { note: e.target.value })} className="mt-1 min-h-10 w-full rounded-lg border border-[#B58A42]/45 bg-white px-2 text-sm" />
                      </label>
                    </div>
                    <button type="button" onClick={() => void saveFulfilment(order.reference)} disabled={saving === order.reference} className="min-h-10 rounded-lg bg-[#682D42] px-4 py-2 text-xs font-semibold text-[#FFF8EE] disabled:opacity-50">
                      {saving === order.reference ? 'Saving…' : 'Save fulfilment update'}
                    </button>
                    {order.paymentMethod === 'Cash on Delivery' && (
                      <button
                        type="button"
                        onClick={() => void collectCodPayment(order.reference)}
                        disabled={paymentSaving === order.reference || order.paymentStatus !== 'PENDING' || order.fulfilmentStatus === 'Cancelled'}
                        className="ml-2 min-h-10 rounded-lg border border-[#B58A42]/60 px-4 py-2 text-xs font-semibold text-[#682D42] disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {paymentSaving === order.reference
                          ? 'Recording collection…'
                          : order.paymentStatus === 'PAID'
                            ? 'COD payment collected'
                            : 'Mark COD payment as collected'}
                      </button>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
