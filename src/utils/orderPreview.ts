export type PreviewOrderSource = 'Website' | 'WhatsApp';
export type PreviewPaymentStatus = 'Pending' | 'Paid' | 'Failed' | 'Refunded';
export type PreviewDeliveryStatus = 'New' | 'Packed' | 'Shipped' | 'Out for delivery' | 'Delivered' | 'Cancelled';

export interface PreviewOrderItem {
  productId: string;
  name: string;
  image: string;
  quantity: number;
  unit: string;
  unitPrice: number;
}

export interface PreviewActivity {
  title: string;
  at: string;
  note?: string;
}

export interface PreviewOrder {
  reference: string;
  date: string;
  source: PreviewOrderSource;
  customer: {
    name: string;
    email: string;
    mobile: string;
    address: string;
    city: string;
    state: string;
    pinCode: string;
  };
  items: PreviewOrderItem[];
  subtotal: number;
  deliveryCharge: number;
  total: number;
  paymentStatus: PreviewPaymentStatus;
  deliveryStatus: PreviewDeliveryStatus;
  courier?: string;
  trackingNumber?: string;
  activity: PreviewActivity[];
}

export const previewDeliverySteps = [
  'Placed',
  'Packed',
  'Shipped',
  'Out for delivery',
  'Delivered',
] as const;

export const previewOrder: PreviewOrder = {
  reference: 'KT-1042',
  date: '26 Jan 2025',
  source: 'WhatsApp',
  customer: {
    name: 'Riya Sharma',
    email: 'riya@example.com',
    mobile: '+91 90000 10420',
    address: '11/6A, Central Market',
    city: 'New Delhi',
    state: 'Delhi',
    pinCode: '110018',
  },
  items: [{
    productId: 'wedding-thali',
    name: 'Wedding Thali',
    image: '/assets/images/prod_thali_clean.jpg',
    quantity: 1,
    unit: 'piece',
    unitPrice: 599,
  }],
  subtotal: 599,
  deliveryCharge: 50,
  total: 649,
  paymentStatus: 'Pending',
  deliveryStatus: 'Shipped',
  courier: 'Delhivery',
  trackingNumber: 'DLV1234567890',
  activity: [
    { title: 'Order placed', at: '26 Jan 2025 · 11:02 AM', note: 'Order confirmed on WhatsApp.' },
    { title: 'Packed', at: '26 Jan 2025 · 02:14 PM' },
    { title: 'Shipped', at: '26 Jan 2025 · 05:47 PM' },
  ],
};

export const previewDeliveredOrder: PreviewOrder = {
  reference: 'KT-1039',
  date: '09 Jan 2025',
  source: 'Website',
  customer: {
    ...previewOrder.customer,
  },
  items: [{
    productId: 'designer-lace',
    name: 'Designer Lace',
    image: '/assets/images/prod_laces_clean.jpg',
    quantity: 2,
    unit: 'piece',
    unitPrice: 750,
  }],
  subtotal: 1500,
  deliveryCharge: 120,
  total: 1620,
  paymentStatus: 'Paid',
  deliveryStatus: 'Delivered',
  courier: 'Delhivery',
  trackingNumber: 'DLV9876543210',
  activity: [
    { title: 'Order placed', at: '09 Jan 2025 · 10:15 AM' },
    { title: 'Packed', at: '09 Jan 2025 · 01:40 PM' },
    { title: 'Shipped', at: '10 Jan 2025 · 09:20 AM' },
    { title: 'Out for delivery', at: '11 Jan 2025 · 08:10 AM' },
    { title: 'Delivered', at: '11 Jan 2025 · 01:12 PM' },
  ],
};

export const previewAdminOrders: PreviewOrder[] = [
  {
    ...previewOrder,
    reference: 'KT-1043',
    source: 'Website',
    date: '26 Jan 2025',
    paymentStatus: 'Pending',
    deliveryStatus: 'New',
    courier: '',
    trackingNumber: '',
    activity: [{ title: 'Order placed', at: '26 Jan 2025 · 11:02 AM' }],
  },
  {
    ...previewOrder,
    reference: 'KT-1041',
    source: 'WhatsApp',
    customer: { ...previewOrder.customer, name: 'Anaya Mehta', email: 'anaya@example.com' },
    total: 699,
    subtotal: 599,
    deliveryCharge: 100,
    paymentStatus: 'Paid',
    deliveryStatus: 'Packed',
  },
  previewOrder,
  previewDeliveredOrder,
];

export const formatPreviewMoney = (value: number) =>
  `₹${value.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
