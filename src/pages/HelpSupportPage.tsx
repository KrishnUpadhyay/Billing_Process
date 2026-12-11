import React from 'react';
import { Card } from '@/components/ui';

export function HelpSupportPage() {
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      <Card className="space-y-2">
        <h3 className="font-bold text-maroon-900 dark:text-cream-100">Quick Billing Guide (ઝડપી બિલિંગ માર્ગદર્શિકા)</h3>
        <ul className="list-disc space-y-1 pl-5 text-sm text-gray-700 dark:text-gray-300">
          <li>Go to <strong>New Bill (નવું બિલ)</strong> and tap products to add to cart.</li>
          <li>Select <strong>Retail</strong> or <strong>Wholesale</strong> price tier or pick a customer to auto-apply their tier.</li>
          <li>Supports decimal quantities (0.250 kg, 0.500 kg, 1.750 kg) and Box-to-Kg conversion without double stock deduction.</li>
          <li>Reprinting an old bill from <strong>Invoice History</strong> never creates duplicates or deducts stock again.</li>
        </ul>
      </Card>

      <Card className="space-y-2">
        <h3 className="font-bold text-maroon-900 dark:text-cream-100">Printer &amp; Offline Setup</h3>
        <ul className="list-disc space-y-1 pl-5 text-sm text-gray-700 dark:text-gray-300">
          <li>Supports <strong>A4</strong>, <strong>A5</strong>, <strong>80mm</strong>, and <strong>58mm</strong> thermal printers via browser print.</li>
          <li>For thermal printers, disable &ldquo;Headers and Footers&rdquo; and set Margins to &ldquo;None&rdquo; in Chrome/Edge print dialog.</li>
          <li>Offline bills are safely queued in IndexedDB with unique idempotency keys and sync automatically when internet returns.</li>
        </ul>
      </Card>
    </div>
  );
}
