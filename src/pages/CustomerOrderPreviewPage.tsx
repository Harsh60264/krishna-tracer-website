import { SafeImage } from '../components/SafeImage';
import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Circle, Clock3, Mail, Package, Truck } from 'lucide-react';
import { PreviewBadge } from '../components/PreviewBadge';
import {
  formatPreviewMoney,
  previewDeliveredOrder,
  previewOrder,
  previewDeliverySteps,
  type PreviewOrder,
} from '../utils/orderPreview';
import {
  CUSTOMER_OTP_LENGTH,
  isValidCustomerOtp,
  normalizeCustomerOtp,
} from '../utils/customerOtp';

interface CustomerOrderPreviewPageProps {
  currentPath: string;
  onNavigate: (path: string) => void;
}

function getPreviewOrder(): PreviewOrder {
  const reference = new URLSearchParams(window.location.search).get('order');
  return reference === previewDeliveredOrder.reference ? previewDeliveredOrder : previewOrder;
}

function PreviewNotice({ onNavigate }: { onNavigate: (path: string) => void }) {
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#B58A42]/30 bg-white/70 p-3">
      <div className="flex items-center gap-2.5">
        <PreviewBadge />
        <p className="text-xs text-[#352D2F]/75">Fictional data only. No email or order is sent.</p>
      </div>
      <button
        type="button"
        onClick={() => onNavigate('/preview/admin/orders')}
        className="text-xs font-semibold text-[#682D42] underline underline-offset-4"
      >
        Admin orders preview
      </button>
    </div>
  );
}

function StatusPill({ children, tone = 'green' }: { children: React.ReactNode; tone?: 'green' | 'amber' | 'rose' }) {
  const tones = {
    green: 'bg-emerald-100 text-emerald-800',
    amber: 'bg-amber-100 text-amber-800',
    rose: 'bg-[#F6DCE3] text-[#682D42]',
  };
  return <span className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${tones[tone]}`}>{children}</span>;
}

export function CustomerOrderPreviewPage({ currentPath, onNavigate }: CustomerOrderPreviewPageProps) {
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [email, setEmail] = useState('riya@example.com');
  const [code, setCode] = useState('00472891');
  const [error, setError] = useState('');
  const order = getPreviewOrder();

  const sendCode = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    setStep('code');
  };

  const verifyCode = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!isValidCustomerOtp(code)) {
      setError('Enter the 8-digit preview code.');
      return;
    }
    setError('');
    onNavigate('/preview/my-orders');
  };

  const previewHeader = <PreviewNotice onNavigate={onNavigate} />;

  if (currentPath === '/preview/account') {
    return (
      <section className="public-container min-h-[65vh] py-8 sm:py-12">
        {previewHeader}
        <div className="mx-auto max-w-xl rounded-2xl border border-[#B58A42]/40 bg-white/50 p-5 shadow-sm sm:p-8">
          <div className="mb-6 text-center">
            <h1 className="font-serif text-3xl font-bold text-[#682D42]">
              {step === 'email' ? 'Sign in with email' : 'Enter email code'}
            </h1>
            <p className="mt-2 text-sm text-[#352D2F]/70">
              {step === 'email'
                ? 'We’ll use an 8-digit code to preview the sign-in flow.'
                : `Enter the 8-digit code for ${email}.`}
            </p>
          </div>

          {step === 'email' ? (
            <form onSubmit={sendCode} className="space-y-5">
              <label className="block text-sm font-semibold text-[#352D2F]">
                Email
                <span className="relative mt-2 block">
                  <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#682D42]" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    className="min-h-12 w-full rounded-lg border border-[#B58A42]/45 bg-white pl-10 pr-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#682D42]/30"
                    placeholder="you@example.com"
                  />
                </span>
              </label>
              <button type="submit" className="min-h-12 w-full rounded-lg bg-[#682D42] px-4 font-semibold text-[#FFF8EE] hover:bg-[#4F1E30]">
                Send code
              </button>
              <p className="text-center text-xs text-[#352D2F]/65">Preview only — no email or OTP will be sent.</p>
            </form>
          ) : (
            <form onSubmit={verifyCode} className="space-y-5">
              <label className="block text-sm font-semibold text-[#352D2F]">
                8-digit code
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={CUSTOMER_OTP_LENGTH}
                  required
                  pattern="[0-9]{8}"
                  value={code}
                  onChange={(event) => setCode(normalizeCustomerOtp(event.target.value))}
                  onPaste={(event) => {
                    event.preventDefault();
                    setCode(normalizeCustomerOtp(event.clipboardData.getData('text')));
                  }}
                  className="mt-2 min-h-14 w-full rounded-lg border border-[#B58A42]/45 bg-white px-4 text-center font-mono text-2xl tracking-[0.7em] text-[#682D42] focus:outline-none focus:ring-2 focus:ring-[#682D42]/30"
                  aria-label="8-digit preview code"
                />
              </label>
              <button type="submit" disabled={!isValidCustomerOtp(code)} className="min-h-12 w-full rounded-lg bg-[#682D42] px-4 font-semibold text-[#FFF8EE] hover:bg-[#4F1E30] disabled:opacity-60">
                Verify &amp; sign in
              </button>
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#352D2F]/65">Preview code: <strong>00472891</strong> (not sent)</span>
                <button type="button" onClick={() => setStep('email')} className="font-semibold text-[#682D42] underline underline-offset-4">
                  Change email
                </button>
              </div>
            </form>
          )}
          {error && <p role="alert" className="mt-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
        </div>
      </section>
    );
  }

  if (currentPath === '/preview/my-orders') {
    return (
      <section className="public-container min-h-[65vh] py-8 sm:py-12">
        {previewHeader}
        <div className="mb-6">
          <h1 className="font-serif text-3xl font-bold text-[#682D42]">My Orders</h1>
          <p className="mt-1 text-sm text-[#352D2F]/70">Track your orders and view order details.</p>
        </div>
        <div className="space-y-4">
          {[previewOrder, previewDeliveredOrder].map((customerOrder) => (
            <article key={customerOrder.reference} className="grid gap-4 rounded-2xl border border-[#B58A42]/40 bg-white/55 p-4 shadow-sm sm:grid-cols-[112px_minmax(0,1fr)_auto] sm:items-center sm:gap-5 sm:p-5">
              <SafeImage src={customerOrder.items[0].image} alt={customerOrder.items[0].name} className="h-28 w-full rounded-xl object-cover sm:h-28 sm:w-28" />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-xs text-[#352D2F]/65">Order No.</p>
                  <strong className="text-sm text-[#682D42]">{customerOrder.reference}</strong>
                  <StatusPill>{customerOrder.deliveryStatus}</StatusPill>
                </div>
                <h2 className="mt-2 font-serif text-xl font-bold text-[#682D42]">{customerOrder.items[0].name}</h2>
                <p className="mt-1 text-sm text-[#352D2F]/75">
                  Total: <strong className="text-[#352D2F]">{formatPreviewMoney(customerOrder.total)}</strong>
                  <span className="mx-2 text-[#B58A42]">|</span>
                  Placed on: {customerOrder.date}
                </p>
                <p className="mt-1 text-xs text-[#352D2F]/65">Payment: {customerOrder.paymentStatus}</p>
              </div>
              <div className="flex flex-wrap gap-2 sm:flex-col">
                <button
                  type="button"
                  onClick={() => onNavigate(`/preview/track-order?order=${customerOrder.reference}`)}
                  className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-[#682D42] px-4 text-sm font-semibold text-[#FFF8EE]"
                >
                  Track order <ArrowRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate(`/preview/order-confirmation?order=${customerOrder.reference}`)}
                  className="min-h-9 text-xs font-semibold text-[#682D42] underline underline-offset-4"
                >
                  View confirmation
                </button>
              </div>
            </article>
          ))}
        </div>
      </section>
    );
  }

  if (currentPath === '/preview/order-confirmation') {
    return (
      <section className="public-container min-h-[65vh] py-8 sm:py-12">
        {previewHeader}
        <div className="mx-auto max-w-2xl rounded-2xl border border-[#B58A42]/40 bg-white/55 p-5 text-center shadow-sm sm:p-9">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#F6DCE3] text-[#682D42]">
            <Check className="h-8 w-8" />
          </div>
          <h1 className="mt-4 font-serif text-3xl font-bold text-[#682D42]">Order placed</h1>
          <p className="mt-2 text-sm text-[#352D2F]/70">Your preview order was confirmed on {order.source}. No real order was created.</p>
          <p className="mt-5 inline-flex rounded-full bg-[#F6DCE3] px-4 py-2 text-sm text-[#682D42]">
            Order No. <strong className="ml-2">{order.reference}</strong>
          </p>

          <div className="mt-6 grid gap-4 rounded-xl border border-[#B58A42]/35 p-4 text-left sm:grid-cols-[88px_minmax(0,1fr)_auto] sm:items-center">
            <SafeImage src={order.items[0].image} alt={order.items[0].name} className="h-20 w-20 rounded-lg object-cover" />
            <div>
              <h2 className="font-serif text-lg font-bold text-[#682D42]">{order.items[0].name}</h2>
              <p className="text-sm text-[#352D2F]/70">Qty: {order.items[0].quantity} {order.items[0].unit}</p>
            </div>
            <strong className="text-lg text-[#682D42]">{formatPreviewMoney(order.total)}</strong>
          </div>

          <dl className="mt-4 divide-y divide-[#B58A42]/20 rounded-xl border border-[#B58A42]/30 text-left text-sm">
            <div className="flex justify-between p-3 font-semibold text-[#682D42]"><dt>Total</dt><dd>{formatPreviewMoney(order.total)}</dd></div>
            <div className="flex justify-between p-3"><dt>Payment status</dt><dd><StatusPill tone={order.paymentStatus === 'Paid' ? 'green' : 'amber'}>{order.paymentStatus}</StatusPill></dd></div>
          </dl>

          <button type="button" onClick={() => onNavigate(`/preview/track-order?order=${order.reference}`)} className="mt-5 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-lg bg-[#682D42] px-5 font-semibold text-[#FFF8EE] sm:w-auto">
            <Package className="h-4 w-4" /> Track order
          </button>
          <button type="button" onClick={() => onNavigate('/store')} className="mt-3 flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border border-[#682D42] px-5 text-sm font-semibold text-[#682D42] sm:mx-auto sm:w-auto">
            Continue shopping
          </button>
        </div>
      </section>
    );
  }

  const currentStep = order.deliveryStatus === 'New'
    ? 0
    : order.deliveryStatus === 'Cancelled'
      ? -1
      : previewDeliverySteps.indexOf(order.deliveryStatus);
  return (
    <section className="public-container min-h-[65vh] py-8 sm:py-12">
      {previewHeader}
      <h1 className="mb-5 font-serif text-3xl font-bold text-[#682D42]">Track order</h1>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.35fr)_minmax(280px,0.65fr)]">
        <div className="space-y-5">
          <article className="rounded-2xl border border-[#B58A42]/40 bg-white/55 p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-sm text-[#682D42]">Order No. <strong>{order.reference}</strong></h2>
              <StatusPill>{order.deliveryStatus}</StatusPill>
            </div>
            <p className="mt-2 text-sm">Product: {order.items[0].name}</p>
            <p className="mt-1 text-sm">Total: <strong>{formatPreviewMoney(order.total)}</strong></p>
            <p className="mt-3 flex items-center justify-between border-t border-[#B58A42]/20 pt-3 text-sm">
              <span>Payment status</span>
              <StatusPill tone={order.paymentStatus === 'Paid' ? 'green' : 'amber'}>{order.paymentStatus}</StatusPill>
            </p>
          </article>

          <ol className="space-y-0 rounded-2xl border border-[#B58A42]/35 bg-white/45 p-5">
            {previewDeliverySteps.map((status, index) => {
              const complete = index <= currentStep;
              const active = index === currentStep;
              const activity = order.activity.find((item) => item.title === (status === 'Placed' ? 'Order placed' : status));
              const Icon = index === 0 ? Check : index < 3 ? Package : Truck;
              return (
                <li key={status} className="relative flex min-h-[76px] gap-4 last:min-h-0" aria-current={active ? 'step' : undefined}>
                  {index < previewDeliverySteps.length - 1 && <span className={`absolute left-[13px] top-7 h-[calc(100%-1rem)] border-l-2 ${complete ? 'border-[#682D42]' : 'border-dashed border-[#B58A42]/50'}`} aria-hidden="true" />}
                  <span className={`relative z-10 mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border ${complete ? 'border-[#682D42] bg-[#682D42] text-white' : 'border-[#B58A42]/60 bg-[#FFF8EE] text-[#B58A42]'}`}>
                    {complete ? <Icon className="h-4 w-4" /> : <Circle className="h-3 w-3" />}
                  </span>
                  <div className="min-w-0 flex-1 pb-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className={`font-serif font-bold ${active ? 'text-[#682D42]' : complete ? 'text-[#352D2F]' : 'text-[#352D2F]/65'}`}>{status}</h3>
                      {activity && <span className="text-[11px] text-[#352D2F]/60">{activity.at}</span>}
                    </div>
                    <p className="mt-0.5 text-xs text-[#352D2F]/65">{activity?.note || (complete ? `Your order has been ${status.toLowerCase()}.` : 'Upcoming')}</p>
                  </div>
                </li>
              );
            })}
          </ol>
        </div>

        <aside className="space-y-4">
          <div className="rounded-2xl border border-[#B58A42]/35 bg-white/55 p-5">
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#F6DCE3] text-[#682D42]"><Truck className="h-5 w-5" /></span>
              <div>
                <h2 className="font-serif text-lg font-bold text-[#682D42]">Courier tracking</h2>
                <p className="text-xs text-[#352D2F]/65">{order.courier || 'Courier not assigned'}</p>
              </div>
            </div>
            {order.trackingNumber && <p className="mt-4 text-sm">Tracking number: <strong className="break-all">{order.trackingNumber}</strong></p>}
          </div>
          <button type="button" onClick={() => onNavigate('/preview/my-orders')} className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border border-[#682D42] px-4 text-sm font-semibold text-[#682D42]">
            <ArrowLeft className="h-4 w-4" /> Back to My Orders
          </button>
          <p className="flex items-center gap-2 text-xs text-[#352D2F]/60"><Clock3 className="h-4 w-4" /> Later delivery steps are shown as upcoming.</p>
        </aside>
      </div>
    </section>
  );
}
