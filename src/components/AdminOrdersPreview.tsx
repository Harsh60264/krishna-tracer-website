import { SafeImage } from './SafeImage';
import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ClipboardList,
  ExternalLink,
  Mail,
  MapPin,
  Menu,
  Package,
  Phone,
  Plus,
  Search,
  Settings,
  Tag,
  Truck,
  UserRound,
  X,
} from 'lucide-react';
import { BrandLogo } from './Ornaments';
import { PreviewBadge } from './PreviewBadge';
import {
  formatPreviewMoney,
  previewAdminOrders,
  previewOrder,
  type PreviewActivity,
  type PreviewDeliveryStatus,
  type PreviewOrder,
  type PreviewPaymentStatus,
} from '../utils/orderPreview';

interface AdminOrdersPreviewProps {
  currentPath: string;
  onNavigate: (path: string) => void;
}

const deliveryStatuses: PreviewDeliveryStatus[] = ['New', 'Packed', 'Shipped', 'Out for delivery', 'Delivered', 'Cancelled'];
const paymentStatuses: PreviewPaymentStatus[] = ['Pending', 'Paid', 'Failed', 'Refunded'];
const addOrderProducts = [
  { productId: 'wedding-thali', name: 'Wedding Thali', image: '/assets/images/prod_thali_clean.jpg', unit: 'piece', unitPrice: 599 },
  { productId: 'designer-lace', name: 'Designer Lace', image: '/assets/images/prod_laces_clean.jpg', unit: 'piece', unitPrice: 750 },
];

function StatusBadge({ children, kind = 'neutral' }: { children: React.ReactNode; kind?: 'neutral' | 'payment' | 'delivery' }) {
  const classes = kind === 'payment'
    ? children === 'Paid' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-900'
    : kind === 'delivery'
      ? children === 'Delivered' ? 'bg-emerald-100 text-emerald-800' : children === 'Shipped' ? 'bg-indigo-100 text-indigo-800' : 'bg-[#F6DCE3] text-[#682D42]'
      : 'bg-[#F6DCE3] text-[#682D42]';
  return <span className={`inline-flex items-center rounded-full px-3 py-1 text-[11px] font-semibold ${classes}`}>{children}</span>;
}

function PreviewFrame({
  children,
  onNavigate,
}: {
  children: React.ReactNode;
  onNavigate: (path: string) => void;
}) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  return (
    <div className="min-h-screen bg-[#FFF8EE] text-[#352D2F] md:flex">
      <aside className="hidden w-56 shrink-0 flex-col justify-between border-r border-[#B58A42]/30 p-4 md:flex lg:w-64 lg:p-5">
        <div>
          <div className="flex items-center gap-3 border-b border-[#B58A42]/25 pb-5">
            <BrandLogo size={42} />
            <div>
              <p className="font-serif text-lg font-bold leading-tight text-[#682D42]">Krishna Tracer</p>
              <p className="text-[9px] font-semibold tracking-widest text-[#B58A42]">TILAK NAGAR · DELHI</p>
            </div>
          </div>
          <nav className="mt-6 space-y-2" aria-label="Preview admin navigation">
            {[
              { label: 'Products', icon: Package },
              { label: 'Categories', icon: Tag },
              { label: 'Orders', icon: ClipboardList, active: true },
              { label: 'Website Settings', icon: Settings },
            ].map(({ label, icon: Icon, active }) => (
              <button
                type="button"
                key={label}
                onClick={() => label === 'Orders' && onNavigate('/preview/admin/orders')}
                className={`flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-sm ${active ? 'bg-[#F6DCE3] font-semibold text-[#682D42]' : 'text-[#352D2F]/70'}`}
              >
                <Icon className="h-4 w-4 text-[#B58A42]" /> {label}
              </button>
            ))}
          </nav>
        </div>
        <div className="space-y-2 border-t border-[#B58A42]/25 pt-4">
          <button type="button" onClick={() => onNavigate('/store')} className="flex min-h-10 items-center gap-2 px-2 text-xs font-semibold text-[#682D42]">
            <ExternalLink className="h-4 w-4" /> View Website
          </button>
          <button type="button" onClick={() => onNavigate('/preview/account')} className="flex min-h-10 items-center gap-2 px-2 text-xs font-semibold text-[#682D42]">
            <UserRound className="h-4 w-4" /> Customer preview
          </button>
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        <header className="flex min-h-14 items-center justify-between border-b border-[#B58A42]/25 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2 md:hidden"><BrandLogo size={30} /><span className="font-serif font-bold text-[#682D42]">Store Admin</span></div>
            <span className="hidden font-serif text-lg font-bold text-[#682D42] md:block">Store Admin</span>
          </div>
          <div className="flex items-center gap-3 text-xs text-[#352D2F]/70">
            <PreviewBadge />
            <span className="hidden sm:inline">Demo admin</span>
            <button type="button" onClick={() => setMobileMenuOpen(!mobileMenuOpen)} className="rounded-lg p-2 text-[#682D42] md:hidden" aria-label="Toggle preview admin menu" aria-expanded={mobileMenuOpen}>
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </header>
        {mobileMenuOpen && (
          <nav className="space-y-1 border-b border-[#B58A42]/25 bg-[#FFF8EE] p-3 md:hidden">
            <button type="button" onClick={() => { onNavigate('/preview/admin/orders'); setMobileMenuOpen(false); }} className="flex min-h-10 w-full items-center gap-2 rounded-lg bg-[#F6DCE3] px-3 text-sm font-semibold text-[#682D42]"><ClipboardList className="h-4 w-4" /> Orders</button>
            <button type="button" onClick={() => { onNavigate('/preview/account'); setMobileMenuOpen(false); }} className="flex min-h-10 w-full items-center gap-2 px-3 text-sm text-[#682D42]"><UserRound className="h-4 w-4" /> Customer preview</button>
            <button type="button" onClick={() => { onNavigate('/store'); setMobileMenuOpen(false); }} className="flex min-h-10 w-full items-center gap-2 px-3 text-sm text-[#682D42]"><ExternalLink className="h-4 w-4" /> View Website</button>
          </nav>
        )}
        <main className="min-w-0 p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}

function OrderListEntry({ order, onOpen, compact = false }: { order: PreviewOrder; onOpen: () => void; compact?: boolean }) {
  if (compact) {
    return (
      <article className="rounded-xl border border-[#B58A42]/35 bg-white/55 p-4">
        <div className="flex items-start justify-between gap-3">
          <div><p className="text-[10px] uppercase tracking-wide text-[#352D2F]/55">Order</p><p className="font-serif text-lg font-bold text-[#682D42]">{order.reference}</p></div>
          <button type="button" onClick={onOpen} className="min-h-9 rounded-lg border border-[#B58A42]/50 px-3 text-xs font-semibold text-[#682D42]">View</button>
        </div>
        <p className="mt-1 text-sm">{order.customer.name}</p>
        <div className="mt-3 grid grid-cols-2 gap-3 text-xs">
          <div><p className="text-[#352D2F]/55">Source</p><p>{order.source}</p></div>
          <div><p className="text-[#352D2F]/55">Total</p><p className="font-semibold">{formatPreviewMoney(order.total)}</p></div>
          <div><p className="text-[#352D2F]/55">Payment</p><StatusBadge kind="payment">{order.paymentStatus}</StatusBadge></div>
          <div><p className="text-[#352D2F]/55">Delivery</p><StatusBadge kind="delivery">{order.deliveryStatus}</StatusBadge></div>
        </div>
      </article>
    );
  }
  return (
    <tr className="border-t border-[#B58A42]/20 text-sm">
      <td className="px-4 py-4 font-serif font-bold text-[#682D42]">{order.reference}<p className="mt-0.5 font-sans text-[11px] font-normal text-[#352D2F]/60">{order.date}</p></td>
      <td className="px-4 py-4">{order.customer.name}</td>
      <td className="px-4 py-4"><span className="rounded-full bg-[#B58A42]/10 px-3 py-1 text-xs">{order.source}</span></td>
      <td className="px-4 py-4 font-semibold">{formatPreviewMoney(order.total)}</td>
      <td className="px-4 py-4"><StatusBadge kind="payment">{order.paymentStatus}</StatusBadge></td>
      <td className="px-4 py-4"><StatusBadge kind="delivery">{order.deliveryStatus}</StatusBadge></td>
      <td className="px-4 py-4 text-right"><button type="button" onClick={onOpen} className="min-h-9 rounded-lg border border-[#B58A42]/50 px-4 text-xs font-semibold text-[#682D42] hover:bg-[#F6DCE3]/40">View</button></td>
    </tr>
  );
}

export function AdminOrdersPreview({ currentPath, onNavigate }: AdminOrdersPreviewProps) {
  const [orders, setOrders] = useState<PreviewOrder[]>(previewAdminOrders);
  const [search, setSearch] = useState('');
  const [deliveryFilter, setDeliveryFilter] = useState('All');
  const [paymentFilter, setPaymentFilter] = useState('All');
  const [draftStatus, setDraftStatus] = useState<PreviewDeliveryStatus>(previewOrder.deliveryStatus);
  const [draftCourier, setDraftCourier] = useState(previewOrder.courier || '');
  const [draftTracking, setDraftTracking] = useState(previewOrder.trackingNumber || '');
  const [notice, setNotice] = useState('');
  const [form, setForm] = useState({
    customerName: '',
    email: '',
    mobile: '',
    address: '',
    productId: addOrderProducts[0].productId,
    quantity: 1,
    deliveryCharge: 50,
    paymentStatus: 'Pending' as PreviewPaymentStatus,
  });

  const isNewOrderRoute = currentPath === '/preview/admin/orders/new';
  const selectedReference = currentPath.startsWith('/preview/admin/orders/')
    ? decodeURIComponent(currentPath.split('/').at(-1) || '')
    : '';
  const selectedOrder = orders.find((order) => order.reference === selectedReference);
  const filteredOrders = useMemo(() => {
    const query = search.trim().toLowerCase();
    return orders.filter((order) => {
      const matchesSearch = !query ||
        order.reference.toLowerCase().includes(query) ||
        order.customer.name.toLowerCase().includes(query) ||
        order.customer.email.toLowerCase().includes(query);
      return matchesSearch &&
        (deliveryFilter === 'All' || order.deliveryStatus === deliveryFilter) &&
        (paymentFilter === 'All' || order.paymentStatus === paymentFilter);
    });
  }, [orders, search, deliveryFilter, paymentFilter]);

  useEffect(() => {
    if (!selectedOrder) return;
    setDraftStatus(selectedOrder.deliveryStatus);
    setDraftCourier(selectedOrder.courier || '');
    setDraftTracking(selectedOrder.trackingNumber || '');
  }, [selectedOrder]);

  const saveTrackingUpdate = () => {
    if (!selectedOrder) return;
    const event: PreviewActivity = {
      title: draftStatus,
      at: 'Preview update · just now',
      note: 'Saved locally for this preview only.',
    };
    setOrders((current) => current.map((order) => order.reference === selectedOrder.reference
      ? {
        ...order,
        deliveryStatus: draftStatus,
        courier: draftCourier,
        trackingNumber: draftTracking,
        activity: [...order.activity, event],
      }
      : order));
    setNotice('Preview update applied locally. No order data was saved.');
  };

  const product = addOrderProducts.find((item) => item.productId === form.productId) || addOrderProducts[0];
  const subtotal = product.unitPrice * form.quantity;
  const total = subtotal + form.deliveryCharge;

  const addPreviewOrder = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const lastNumber = orders.reduce((max, order) => Math.max(max, Number(order.reference.split('-')[1]) || 0), 0);
    const reference = `KT-${lastNumber + 1}`;
    const activity: PreviewActivity[] = [{
      title: 'Order placed',
      at: 'Preview order · just now',
      note: 'Confirmed WhatsApp order (fictional preview).',
    }];
    const nextOrder: PreviewOrder = {
      reference,
      date: 'Preview date',
      source: 'WhatsApp',
      customer: {
        name: form.customerName,
        email: form.email,
        mobile: form.mobile,
        address: form.address,
        city: 'New Delhi',
        state: 'Delhi',
        pinCode: '110018',
      },
      items: [{
        productId: product.productId,
        name: product.name,
        image: product.image,
        quantity: form.quantity,
        unit: product.unit,
        unitPrice: product.unitPrice,
      }],
      subtotal,
      deliveryCharge: form.deliveryCharge,
      total,
      paymentStatus: form.paymentStatus,
      deliveryStatus: 'New',
      activity,
    };
    setOrders((current) => [nextOrder, ...current]);
    setNotice('');
    onNavigate(`/preview/admin/orders/${reference}`);
  };

  return (
    <PreviewFrame onNavigate={onNavigate}>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#B58A42]/30 bg-white/65 p-3">
        <p className="text-xs text-[#352D2F]/70">Fictional order data. Changes in this preview are kept in component memory only.</p>
        <button type="button" onClick={() => onNavigate('/preview/account')} className="text-xs font-semibold text-[#682D42] underline underline-offset-4">Customer screens</button>
      </div>

      {isNewOrderRoute ? (
        <section className="mx-auto max-w-3xl">
          <button type="button" onClick={() => onNavigate('/preview/admin/orders')} className="mb-4 inline-flex min-h-9 items-center gap-2 text-sm font-semibold text-[#682D42]"><ArrowLeft className="h-4 w-4" /> Back to orders</button>
          <div className="mb-5">
            <h1 className="font-serif text-3xl font-bold text-[#682D42]">Add order <PreviewBadge /></h1>
            <p className="mt-1 text-sm text-[#352D2F]/70">Record a confirmed WhatsApp order in this fictional preview.</p>
          </div>
          <form onSubmit={addPreviewOrder} className="space-y-5 rounded-2xl border border-[#B58A42]/35 bg-white/55 p-4 sm:p-6">
            <div className="rounded-lg bg-[#F6DCE3]/50 p-3 text-xs text-[#682D42]">Preview only: this form does not create or save a real order.</div>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="text-xs font-semibold text-[#682D42]">Customer name
                <input required value={form.customerName} onChange={(event) => setForm((current) => ({ ...current, customerName: event.target.value }))} className="mt-1 min-h-11 w-full rounded-lg border border-[#B58A42]/40 bg-white px-3 text-sm text-[#352D2F]" />
              </label>
              <label className="text-xs font-semibold text-[#682D42]">Customer email
                <input required type="email" value={form.email} onChange={(event) => setForm((current) => ({ ...current, email: event.target.value }))} className="mt-1 min-h-11 w-full rounded-lg border border-[#B58A42]/40 bg-white px-3 text-sm text-[#352D2F]" />
              </label>
              <label className="text-xs font-semibold text-[#682D42]">Mobile
                <input required type="tel" value={form.mobile} onChange={(event) => setForm((current) => ({ ...current, mobile: event.target.value }))} className="mt-1 min-h-11 w-full rounded-lg border border-[#B58A42]/40 bg-white px-3 text-sm text-[#352D2F]" />
              </label>
              <label className="text-xs font-semibold text-[#682D42]">Order source
                <input readOnly value="WhatsApp · confirmed" className="mt-1 min-h-11 w-full rounded-lg border border-[#B58A42]/30 bg-[#F6DCE3]/25 px-3 text-sm text-[#352D2F]/70" />
              </label>
              <label className="text-xs font-semibold text-[#682D42] sm:col-span-2">Delivery address
                <input required value={form.address} onChange={(event) => setForm((current) => ({ ...current, address: event.target.value }))} className="mt-1 min-h-11 w-full rounded-lg border border-[#B58A42]/40 bg-white px-3 text-sm text-[#352D2F]" />
              </label>
              <label className="text-xs font-semibold text-[#682D42]">Item
                <select value={form.productId} onChange={(event) => setForm((current) => ({ ...current, productId: event.target.value }))} className="mt-1 min-h-11 w-full rounded-lg border border-[#B58A42]/40 bg-white px-3 text-sm text-[#352D2F]">
                  {addOrderProducts.map((item) => <option key={item.productId} value={item.productId}>{item.name} · {formatPreviewMoney(item.unitPrice)} per {item.unit}</option>)}
                </select>
              </label>
              <label className="text-xs font-semibold text-[#682D42]">Quantity
                <input required type="number" min={1} value={form.quantity} onChange={(event) => setForm((current) => ({ ...current, quantity: Math.max(1, Number(event.target.value) || 1) }))} className="mt-1 min-h-11 w-full rounded-lg border border-[#B58A42]/40 bg-white px-3 text-sm text-[#352D2F]" />
              </label>
              <label className="text-xs font-semibold text-[#682D42]">Delivery charge
                <input required type="number" min={0} value={form.deliveryCharge} onChange={(event) => setForm((current) => ({ ...current, deliveryCharge: Math.max(0, Number(event.target.value) || 0) }))} className="mt-1 min-h-11 w-full rounded-lg border border-[#B58A42]/40 bg-white px-3 text-sm text-[#352D2F]" />
              </label>
              <label className="text-xs font-semibold text-[#682D42]">Payment status
                <select value={form.paymentStatus} onChange={(event) => setForm((current) => ({ ...current, paymentStatus: event.target.value as PreviewPaymentStatus }))} className="mt-1 min-h-11 w-full rounded-lg border border-[#B58A42]/40 bg-white px-3 text-sm text-[#352D2F]">
                  {paymentStatuses.map((status) => <option key={status}>{status}</option>)}
                </select>
              </label>
            </div>
            <div className="flex items-center justify-between border-t border-[#B58A42]/25 pt-4 font-semibold text-[#682D42]"><span>Preview total</span><span>{formatPreviewMoney(total)}</span></div>
            <button type="submit" className="min-h-11 w-full rounded-lg bg-[#682D42] px-4 font-semibold text-[#FFF8EE] hover:bg-[#4F1E30] sm:w-auto">Add to preview</button>
          </form>
        </section>
      ) : selectedOrder ? (
        <OrderDetail
          order={selectedOrder}
          draftStatus={draftStatus}
          draftCourier={draftCourier}
          draftTracking={draftTracking}
          notice={notice}
          onBack={() => onNavigate('/preview/admin/orders')}
          onStatusChange={setDraftStatus}
          onCourierChange={setDraftCourier}
          onTrackingChange={setDraftTracking}
          onSave={saveTrackingUpdate}
        />
      ) : (
        <section>
          <header className="mb-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="font-serif text-3xl font-bold text-[#682D42]">Orders</h1>
              <p className="mt-1 text-sm text-[#352D2F]/70">Manage, track and fulfil customer orders.</p>
            </div>
            <button type="button" onClick={() => { setForm({ customerName: '', email: '', mobile: '', address: '', productId: addOrderProducts[0].productId, quantity: 1, deliveryCharge: 50, paymentStatus: 'Pending' }); onNavigate('/preview/admin/orders/new'); }} className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-[#682D42] px-4 text-sm font-semibold text-[#FFF8EE]">
              <Plus className="h-4 w-4" /> Add order
            </button>
          </header>

          <div className="mb-5 grid grid-cols-2 gap-3 xl:grid-cols-4">
            {[
              { title: 'New', value: orders.filter((order) => order.deliveryStatus === 'New').length, icon: ClipboardList },
              { title: 'To ship', value: orders.filter((order) => ['New', 'Packed'].includes(order.deliveryStatus)).length, icon: Package },
              { title: 'Shipped', value: orders.filter((order) => order.deliveryStatus === 'Shipped').length, icon: Truck },
              { title: 'Delivered', value: orders.filter((order) => order.deliveryStatus === 'Delivered').length, icon: ClipboardList },
            ].map(({ title, value, icon: Icon }) => (
              <div key={title} className="flex min-h-20 items-center gap-3 rounded-xl border border-[#B58A42]/35 bg-white/55 p-3 sm:p-4">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#F6DCE3] text-[#682D42]"><Icon className="h-5 w-5" /></span>
                <div><p className="text-xs text-[#352D2F]/65">{title}</p><p className="font-serif text-xl font-bold text-[#682D42]">{value}</p></div>
              </div>
            ))}
          </div>

          <div className="mb-4 grid gap-3 xl:grid-cols-[minmax(240px,1fr)_220px_220px]">
            <label className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#B58A42]" />
              <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search by order ID or customer..." className="min-h-11 w-full rounded-lg border border-[#B58A42]/40 bg-white pl-10 pr-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#682D42]/20" />
            </label>
            <select aria-label="Filter by delivery status" value={deliveryFilter} onChange={(event) => setDeliveryFilter(event.target.value)} className="min-h-11 rounded-lg border border-[#B58A42]/40 bg-white px-3 text-sm">
              <option value="All">All order statuses</option>
              {deliveryStatuses.map((status) => <option key={status}>{status}</option>)}
            </select>
            <select aria-label="Filter by payment status" value={paymentFilter} onChange={(event) => setPaymentFilter(event.target.value)} className="min-h-11 rounded-lg border border-[#B58A42]/40 bg-white px-3 text-sm">
              <option value="All">All payment statuses</option>
              {paymentStatuses.map((status) => <option key={status}>{status}</option>)}
            </select>
          </div>

          {filteredOrders.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[#B58A42]/45 p-8 text-center text-sm text-[#352D2F]/65">No preview orders match these filters.</p>
          ) : (
            <>
              <div className="hidden overflow-x-auto rounded-xl border border-[#B58A42]/35 bg-white/50 xl:block">
                <table className="w-full min-w-[980px] text-left">
                  <thead className="bg-[#FFF8EE] text-[10px] uppercase tracking-wide text-[#682D42]">
                    <tr>{['Order', 'Customer', 'Source', 'Total', 'Payment', 'Delivery', ''].map((heading) => <th key={heading || 'action'} className="px-4 py-3">{heading}</th>)}</tr>
                  </thead>
                  <tbody>{filteredOrders.map((order) => <OrderListEntry key={order.reference} order={order} onOpen={() => onNavigate(`/preview/admin/orders/${order.reference}`)} />)}</tbody>
                </table>
              </div>
              <div className="space-y-3 xl:hidden">
                {filteredOrders.map((order) => <OrderListEntry key={order.reference} order={order} compact onOpen={() => onNavigate(`/preview/admin/orders/${order.reference}`)} />)}
              </div>
            </>
          )}
        </section>
      )}
    </PreviewFrame>
  );
}

function OrderDetail({
  order,
  draftStatus,
  draftCourier,
  draftTracking,
  notice,
  onBack,
  onStatusChange,
  onCourierChange,
  onTrackingChange,
  onSave,
}: {
  order: PreviewOrder;
  draftStatus: PreviewDeliveryStatus;
  draftCourier: string;
  draftTracking: string;
  notice: string;
  onBack: () => void;
  onStatusChange: (status: PreviewDeliveryStatus) => void;
  onCourierChange: (value: string) => void;
  onTrackingChange: (value: string) => void;
  onSave: () => void;
}) {
  return (
    <section>
      <button type="button" onClick={onBack} className="mb-4 inline-flex min-h-9 items-center gap-2 text-sm font-semibold text-[#682D42]"><ArrowLeft className="h-4 w-4" /> Back to orders</button>
      <header className="mb-5 flex flex-wrap items-center gap-3">
        <h1 className="font-serif text-3xl font-bold text-[#682D42]">Order {order.reference}</h1>
        <StatusBadge kind="delivery">{order.deliveryStatus}</StatusBadge>
        <StatusBadge kind="payment">{order.paymentStatus}</StatusBadge>
        <p className="text-sm text-[#352D2F]/65">Source: <strong className="text-[#682D42]">{order.source}</strong></p>
      </header>

      {notice && <p role="status" className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}

      <div className="grid gap-5 2xl:grid-cols-[minmax(0,1.15fr)_minmax(320px,0.8fr)]">
        <div className="space-y-5">
          <section className="overflow-hidden rounded-xl border border-[#B58A42]/35 bg-white/55">
            <div className="hidden grid-cols-[minmax(200px,1fr)_100px_130px_120px] border-b border-[#B58A42]/25 px-5 py-3 text-[10px] font-semibold uppercase tracking-wide text-[#682D42] sm:grid">
              <span>Product</span><span>Quantity</span><span>Price (each)</span><span className="text-right">Amount</span>
            </div>
            {order.items.map((item) => (
              <div key={item.productId} className="grid grid-cols-[64px_minmax(0,1fr)] items-center gap-3 border-b border-[#B58A42]/20 p-4 sm:grid-cols-[minmax(200px,1fr)_100px_130px_120px] sm:px-5">
                <SafeImage src={item.image} alt="" className="h-16 w-16 rounded-lg object-cover sm:col-span-1" />
                <div className="min-w-0 sm:contents">
                  <p className="font-serif font-bold text-[#682D42]">{item.name}</p>
                  <p className="text-xs text-[#352D2F]/70 sm:text-sm">{item.quantity} {item.unit}</p>
                  <p className="text-xs sm:text-sm">{formatPreviewMoney(item.unitPrice)}</p>
                  <p className="text-right text-sm font-semibold">{formatPreviewMoney(item.quantity * item.unitPrice)}</p>
                </div>
              </div>
            ))}
            <dl className="space-y-2 p-4 text-sm sm:px-5">
              <div className="flex justify-between"><dt>Subtotal</dt><dd>{formatPreviewMoney(order.subtotal)}</dd></div>
              <div className="flex justify-between"><dt>Delivery</dt><dd>{formatPreviewMoney(order.deliveryCharge)}</dd></div>
              <div className="flex justify-between border-t border-[#B58A42]/25 pt-3 text-base font-bold text-[#682D42]"><dt>Total</dt><dd>{formatPreviewMoney(order.total)}</dd></div>
            </dl>
          </section>

          <section className="rounded-xl border border-[#B58A42]/35 bg-white/55 p-4 sm:p-5">
            <h2 className="font-serif text-xl font-bold text-[#682D42]">Customer</h2>
            <div className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
              <p className="flex items-start gap-2"><UserRound className="mt-0.5 h-4 w-4 text-[#682D42]" />{order.customer.name}</p>
              <p className="flex min-w-0 items-start gap-2 break-all"><Mail className="mt-0.5 h-4 w-4 shrink-0 text-[#682D42]" />{order.customer.email}</p>
              <p className="flex items-start gap-2"><Phone className="mt-0.5 h-4 w-4 text-[#682D42]" />{order.customer.mobile}</p>
              <p className="flex items-start gap-2"><MapPin className="mt-0.5 h-4 w-4 text-[#682D42]" />{order.customer.address}, {order.customer.city}, {order.customer.state} {order.customer.pinCode}</p>
            </div>
          </section>
        </div>

        <div className="space-y-4">
          <section className="rounded-xl border border-[#B58A42]/35 bg-white/55 p-4 sm:p-5">
            <h2 className="font-serif text-xl font-bold text-[#682D42]">Fulfilment</h2>
            <label className="mt-3 block text-xs font-semibold text-[#682D42]">Order status
              <select value={draftStatus} onChange={(event) => onStatusChange(event.target.value as PreviewDeliveryStatus)} className="mt-1 min-h-10 w-full rounded-lg border border-[#B58A42]/40 bg-white px-3 text-sm font-normal text-[#352D2F]">
                {deliveryStatuses.map((status) => <option key={status}>{status}</option>)}
              </select>
            </label>
            <label className="mt-3 block text-xs font-semibold text-[#682D42]">Courier
              <input value={draftCourier} onChange={(event) => onCourierChange(event.target.value)} className="mt-1 min-h-10 w-full rounded-lg border border-[#B58A42]/40 bg-white px-3 text-sm font-normal text-[#352D2F]" />
            </label>
            <label className="mt-3 block text-xs font-semibold text-[#682D42]">Tracking number
              <input value={draftTracking} onChange={(event) => onTrackingChange(event.target.value)} className="mt-1 min-h-10 w-full rounded-lg border border-[#B58A42]/40 bg-white px-3 text-sm font-normal text-[#352D2F]" />
            </label>
            <button type="button" onClick={onSave} className="mt-4 min-h-11 w-full rounded-lg bg-[#682D42] px-4 text-sm font-semibold text-[#FFF8EE]">Save tracking update</button>
            <p className="mt-2 text-center text-[11px] text-[#352D2F]/60">Preview only — changes are not sent to the store.</p>
          </section>

          <section className="flex items-center justify-between rounded-xl border border-[#B58A42]/35 bg-white/55 p-4">
            <h2 className="font-serif text-lg font-bold text-[#682D42]">Payment status</h2>
            <StatusBadge kind="payment">{order.paymentStatus}</StatusBadge>
          </section>

          <section className="rounded-xl border border-[#B58A42]/35 bg-white/55 p-4 sm:p-5">
            <h2 className="font-serif text-xl font-bold text-[#682D42]">Activity</h2>
            <ol className="mt-4 space-y-4 border-l border-[#B58A42]/40 pl-4">
              {order.activity.map((activity, index) => (
                <li key={`${activity.title}-${index}`} className="relative">
                  <span className="absolute -left-[21px] top-1 flex h-3 w-3 items-center justify-center rounded-full bg-[#682D42] ring-4 ring-[#FFF8EE]" />
                  <p className="text-sm font-semibold text-[#682D42]">{activity.title}</p>
                  <p className="text-xs text-[#352D2F]/60">{activity.at}</p>
                  {activity.note && <p className="mt-1 text-xs text-[#352D2F]/70">{activity.note}</p>}
                </li>
              ))}
            </ol>
          </section>
        </div>
      </div>
    </section>
  );
}
