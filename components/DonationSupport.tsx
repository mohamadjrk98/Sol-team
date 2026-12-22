'use client';

import Image from 'next/image';
import { useRef, useState } from 'react';
import { Check, Copy, HeartHandshake, ScanLine } from 'lucide-react';

const account = 'c8f354fe1fcddae09308546154bdfcc8';
const recipient = 'علي حسين الديوب';

export default function DonationSupport() {
  const [message, setMessage] = useState('');
  const [copied, setCopied] = useState(false);
  const accountRef = useRef<HTMLInputElement>(null);

  async function copyAccount() {
    setCopied(false);
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
      await navigator.clipboard.writeText(account);
      setCopied(true);
      setMessage('تم نسخ معرّف الحساب.');
    } catch {
      accountRef.current?.focus();
      accountRef.current?.select();
      setMessage('حدّدنا المعرّف لك؛ يمكنك نسخه يدويًا.');
    }
  }

  return (
    <section id="support" className="section sol-support" aria-labelledby="sol-support-title">
      <div className="container sol-support-card">
        <div className="sol-support-copy">
          <span className="sol-support-kicker"><HeartHandshake size={20} aria-hidden="true"/> دعم المبادرات</span>
          <h2 id="sol-support-title">كن شريكًا في الأثر</h2>
          <p>ساهم في دعم مبادرات فريق أبناء الأرض التطوعي عبر تطبيق شام كاش.</p>
          <ol className="sol-support-steps">
            <li><strong>افتح تطبيق شام كاش.</strong> امسح رمز QR أو انسخ معرّف الحساب أدناه.</li>
            <li>تحقّق من أن اسم المستلم هو <strong>{recipient}</strong> قبل تأكيد التحويل.</li>
            <li>اختر مبلغ الدعم وأتمم التحويل داخل التطبيق بنفسك.</li>
          </ol>
          <div className="sol-support-account">
            <label htmlFor="sol-support-account-id">معرّف حساب شام كاش</label>
            <input id="sol-support-account-id" ref={accountRef} dir="ltr" readOnly value={account}/>
            <button type="button" className="btn sol-support-copy-btn" onClick={copyAccount}>
              {copied ? <Check size={18} aria-hidden="true"/> : <Copy size={18} aria-hidden="true"/>}
              {copied ? 'تم النسخ' : 'نسخ المعرّف'}
            </button>
            <p role="status" aria-live="polite" className="sol-support-feedback">{message}</p>
          </div>
          <small>الموقع لا يستقبل أموالاً أو بيانات دفع، ولا يؤكد نجاح التحويل. يتم الدفع حصراً في تطبيق شام كاش.</small>
        </div>
        <figure className="sol-support-qr">
          <div className="sol-support-qr-image">
            <Image src="/sham-cash-donation.webp" width={1159} height={1536} unoptimized alt="رمز QR لحساب شام كاش باسم علي حسين الديوب" />
          </div>
          <figcaption><ScanLine size={17} aria-hidden="true"/> امسح الرمز عبر شام كاش</figcaption>
          <a href="/sham-cash-donation.webp" download="Sham-Cash-QR.webp">حفظ رمز QR</a>
        </figure>
      </div>
    </section>
  );
}
