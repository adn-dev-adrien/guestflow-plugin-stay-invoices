# Specs — index

The specs of what this repository does: the spec answers *why*, the code answers *what*. Paths and method are those of
GuestFlow ([specs/README.md](https://github.com/adn-dev-adrien/guestFlow/blob/master/specs/README.md)); a spec cited but absent here is one of GuestFlow.
Paths `server/src/plugins/…` and `client/src/plugins/…` are where GuestFlow lays this repository.

## accounting

- `stay-invoices` — each payment of a direct stay (Lodgify included) gets its Qonto invoice (acompte / solde / full, headed with the payment's rank « Échéance 3/4 »), joined to its credit (reconciled transfer or cheque, link, card batch) and mailed to the guest (`stay_invoice`, the confirmation carries the first one); undo cancels it; its number fills the exports' `Pièce` / `pieceRef`. Code: `server/src/plugins/stay-invoices/invoicing.js`, `server/src/domains/payments/utils/stayPaymentsRead.js`, `client/src/plugins/stay-invoices/StayInvoiceSlot.jsx`.
- `platform-stay-direct-payment-invoices` — what a platform guest pays Solio directly (complements, guest-app notes) gets its Qonto invoice too, never the platform's own money. Code: `server/src/plugins/stay-invoices/invoicing.js`, `server/src/domains/payments/utils/stayPaymentsRead.js`.
