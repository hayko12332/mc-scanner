// Every company HaulPanel can connect with, for the Integrations page. Honest status per company:
//   live kinds (eld, quickbooks, factoring, telegram, fmcsa) — work today (or once switched on for the account);
//   requested — we asked the company for partner/API access and wait for their answer;
//   planned   — the company has an API or partner program we can use; not built yet.
// Sources: the partner research of 2026-11 (reports/Партнёры и интеграции HaulPanel.md) and the letters sent since.

import type { EldProvider } from './crm'
import { t } from '../i18n'

export type Category = 'hubs' | 'eld' | 'loadboards' | 'brokers' | 'factoring' | 'fuel' | 'tolls' | 'accounting' | 'payments' | 'vetting' | 'insurance' | 'rates' | 'comms' | 'docs' | 'drivers' | 'automation'
export const CATEGORIES: [Category, string][] = [
  ['eld', t('ELD & GPS')], ['hubs', t('Connect hubs')], ['loadboards', t('Load boards')], ['brokers', t('Broker APIs')], ['factoring', t('Factoring')], ['fuel', t('Fuel cards')],
  ['tolls', t('Tolls & mileage')], ['accounting', t('Accounting')], ['payments', t('Payments')], ['vetting', t('Compliance & vetting')],
  ['insurance', t('Insurance')], ['rates', t('Rate data')], ['comms', t('Email, SMS & phone')], ['docs', t('E-signature')], ['drivers', t('Drivers')], ['automation', t('Automation')],
]
export type Kind = 'eld' | 'quickbooks' | 'factoring' | 'telegram' | 'fmcsa' | 'requested' | 'planned'
export interface App {
  id: string; name: string; maker: string; category: Category; tile: string; tint: string; kind: Kind
  blurb: string; does: string[]; reads: string[]; pending?: string; provider?: EldProvider
  /** The company's site — its logo is /logos/<id>.png when we have one. */
  domain?: string
  /** Host of the company's own MCP server: HaulPanel's AI assistant can work in the account through it. */
  mcp?: string
  /** Connect hubs (aggregators) that also reach this company, by id. */
  via?: string[]
  /** For a hub: what it reaches. */
  reaches?: string
}

const REQUESTED = t('We asked them for partner access to their API and are waiting for their answer. Tap “I use it” so we know it matters to you.')
const PLANNED = t('They have an API or a partner program HaulPanel can use — it isn’t built yet. Tap “I use it”: the most-asked integrations are built first.')

/** A company we can connect with but haven't built yet. */
const soon = (kind: 'requested' | 'planned', id: string, name: string, maker: string, category: Category, tile: string, tint: string, blurb: string, does: string[], reads = [t('Your {name} account — only with your permission', { name })]): App =>
  ({ id, name, maker, category, tile, tint, kind, blurb, does, reads, pending: kind === 'requested' ? REQUESTED : PLANNED })

// Hubs that reach many companies at once
const ELD_HUBS = ['terminal', 'truckercloud', 'catena', 'pathstack']
const SAAS_HUBS = ['zapier', 'pipedream', 'composio']
const ACCT_HUBS = ['merge', 'codat', 'rutter', ...SAAS_HUBS]
const MAIL_HUBS = ['nylas', ...SAAS_HUBS]

const BASE: App[] = [
  // ELD & GPS
  {
    id: 'samsara', provider: 'samsara', kind: 'eld', name: 'Samsara', maker: 'Samsara Inc.', category: 'eld', tile: 'S', tint: '#0b2a4a',
    blurb: t('Live truck locations, drivers’ hours of service and GPS history on your fleet map.'),
    does: [t('Every truck on the fleet map, updated every 2 minutes, with speed and heading'), t('Drivers’ HOS clocks — drive, shift, cycle, break — on each truck'), t('The last 24 hours of GPS trail as soon as you connect'), t('Brokers’ tracking links and ETAs use the ELD position'), t('Trucks are matched to yours by unit number')],
    reads: [t('Vehicles'), t('Vehicle statistics (GPS)'), t('Drivers'), t('ELD compliance (HOS clocks)')],
  },
  {
    id: 'motive', provider: 'motive', kind: 'eld', name: 'Motive', maker: 'Motive Technologies (KeepTruckin)', category: 'eld', tile: 'M', tint: '#1c1c1e',
    blurb: t('Live truck locations and drivers’ available hours from Motive ELDs.'),
    does: [t('Every truck on the fleet map with speed and heading'), t('Drivers’ available drive, shift, cycle and break time'), t('Brokers’ tracking links use the ELD position')],
    reads: [t('Vehicles'), t('Vehicle locations'), t('Users (drivers)'), t('Available time (HOS)')],
    pending: t('Motive approves partner apps before their API can be used. Our request is in review.'),
  },
  soon('planned', 'geotab', 'Geotab', 'Geotab Inc.', 'eld', 'G', '#0b5394', t('Truck locations and HOS from MyGeotab — open SDK, sign in with your MyGeotab user.'), [t('Trucks on the fleet map'), t('Drivers’ duty status and hours left'), t('GPS trail for brokers’ tracking links')]),
  soon('requested', 'aggregator', 'Terminal · TruckerCloud', 'ELD aggregators', 'eld', '40+', '#334155', t('One connection for 40+ ELD brands your carriers use — Omnitracs, PeopleNet, Verizon and more.'), [t('Any carrier’s ELD, whatever the brand'), t('Locations and HOS on the fleet map'), t('Carriers grant access with one consent link')]),
  soon('planned', 'verizon', 'Verizon Connect', 'Verizon Connect', 'eld', 'V', '#cd040b', t('Locations and hours of service from Verizon Connect Reveal.'), [t('Trucks on the fleet map'), t('Drivers’ HOS clocks')]),
  soon('planned', 'omnitracs', 'Omnitracs', 'Solera', 'eld', 'O', '#00539b', t('Locations and hours from Omnitracs ELDs.'), [t('Trucks on the fleet map'), t('Drivers’ HOS clocks')]),
  soon('planned', 'peoplenet', 'Trimble · PeopleNet', 'Trimble Transportation', 'eld', 'T', '#004f9e', t('Locations and hours from PeopleNet and Trimble ELDs.'), [t('Trucks on the fleet map'), t('Drivers’ HOS clocks')]),
  soon('planned', 'platformscience', 'Platform Science', 'Platform Science', 'eld', 'PS', '#111827', t('Locations and hours from Platform Science devices.'), [t('Trucks on the fleet map'), t('Drivers’ HOS clocks')]),
  soon('planned', 'isaac', 'ISAAC', 'ISAAC Instruments', 'eld', 'I', '#e4002b', t('Locations and hours from ISAAC ELDs.'), [t('Trucks on the fleet map'), t('Drivers’ HOS clocks')]),
  soon('planned', 'eroad', 'EROAD', 'EROAD', 'eld', 'E', '#00a3e0', t('Locations and hours from EROAD ELDs.'), [t('Trucks on the fleet map'), t('Drivers’ HOS clocks')]),
  soon('planned', 'zonar', 'Zonar', 'Zonar Systems', 'eld', 'Z', '#0067b1', t('Locations and hours from Zonar ELDs.'), [t('Trucks on the fleet map'), t('Drivers’ HOS clocks')]),
  soon('planned', 'teletrac', 'Teletrac Navman', 'Teletrac Navman', 'eld', 'TN', '#00843d', t('Locations and hours from Teletrac Navman.'), [t('Trucks on the fleet map'), t('Drivers’ HOS clocks')]),

  // Load boards
  soon('requested', 'dat', 'DAT One', 'DAT Freight & Analytics', 'loadboards', 'DAT', '#0046ad', t('Search loads, post trucks and see lane rates without leaving HaulPanel.'), [t('Load search near your trucks, with their hours left'), t('Post trucks'), t('Lane rates next to the offer')]),
  soon('requested', '123lb', '123Loadboard', '123Loadboard', 'loadboards', '123', '#e85d0c', t('Search loads, post trucks and message brokers from HaulPanel.'), [t('Load search'), t('Post trucks'), t('Message brokers and Book Now')]),
  soon('requested', 'directfreight', 'Direct Freight', 'Direct Freight Services', 'loadboards', 'DF', '#1d4ed8', t('Loads and truck posting from Direct Freight with your own login.'), [t('Load search'), t('Post trucks')]),
  soon('planned', 'truckstop', 'Truckstop', 'Truckstop.com', 'loadboards', 'TS', '#f26b21', t('Load search, truck posting and rate insights from Truckstop.'), [t('Load search'), t('Post trucks'), t('Rate insights')]),
  soon('planned', 'truckerpath', 'Trucker Path', 'Trucker Path', 'loadboards', 'TP', '#00a651', t('Loads from the Trucker Path load board.'), [t('Load search'), t('Post trucks')]),

  // Broker APIs
  soon('planned', 'chrobinson', 'C.H. Robinson', 'C.H. Robinson', 'brokers', 'CHR', '#00609c', t('Available loads, offers and tracking updates straight from C.H. Robinson.'), [t('Book CHR loads from HaulPanel'), t('Send check calls and location updates automatically'), t('Get paid faster with documents sent back')]),
  soon('planned', 'uberfreight', 'Uber Freight', 'Uber Freight', 'brokers', 'UF', '#000000', t('Loads and tracking updates with Uber Freight.'), [t('Book loads'), t('Automatic tracking updates')]),

  // Factoring
  {
    id: 'factoring', kind: 'factoring', name: t('Send to factoring'), maker: t('Built into HaulPanel'), category: 'factoring', tile: '$', tint: '#7c3aed',
    blurb: t('One PDF to any factoring company: invoice with their “remit to”, rate con, BOL and POD.'),
    does: [t('Works with every factoring company — by email, nothing to connect'), t('The invoice carries the factor’s “remit to” line'), t('Rate con, BOL and POD are attached in one PDF'), t('The factor’s email is saved on the carrier')],
    reads: [t('Nothing outside HaulPanel')],
  },
  soon('requested', 'otr', 'OTR Solutions', 'OTR Solutions', 'factoring', 'OTR', '#0a3d62', t('Submit invoices to OTR and see advances and payments on each load.'), [t('Send invoices with documents in one tap'), t('Advance and payment status on the load')]),
  soon('planned', 'apex', 'Apex Capital', 'Apex Capital', 'factoring', 'A', '#c8102e', t('Submit invoices to Apex and see their status in HaulPanel.'), [t('Send invoices with documents'), t('Payment status on the load')]),
  soon('planned', 'haulpay', 'HaulPay', 'HaulPay', 'factoring', 'HP', '#00b2a9', t('Invoices and payment status with HaulPay.'), [t('Send invoices'), t('Payment status on the load')]),
  soon('planned', 'rts', 'RTS Financial', 'RTS Financial', 'factoring', 'RTS', '#003a70', t('Invoices to RTS and their payment status.'), [t('Send invoices'), t('Payment status on the load')]),
  soon('planned', 'triumph', 'Triumph', 'Triumph Financial', 'factoring', 'Tr', '#005eb8', t('Invoices to Triumph and their payment status.'), [t('Send invoices'), t('Payment status on the load')]),
  soon('planned', 'tafs', 'TAFS', 'TAFS Inc.', 'factoring', 'TAF', '#e31b23', t('Invoices to TAFS and their payment status.'), [t('Send invoices'), t('Payment status on the load')]),
  soon('planned', 'ecapital', 'eCapital', 'eCapital Corp.', 'factoring', 'eC', '#00467f', t('Invoices to eCapital and their payment status.'), [t('Send invoices'), t('Payment status on the load')]),
  soon('planned', 'denim', 'Denim', 'Denim (Truckstop)', 'factoring', 'D', '#1f3a68', t('Invoices and payments with Denim.'), [t('Send invoices'), t('Payment status on the load')]),

  // Fuel cards
  soon('planned', 'atob', 'AtoB', 'AtoB', 'fuel', 'AB', '#111827', t('Fuel card transactions on each truck, and fuel advances on a load.'), [t('Fuel spend per truck and per load'), t('Fuel advances against a booked load')]),
  soon('planned', 'coast', 'Coast', 'Coast', 'fuel', 'C', '#2563eb', t('Fuel card spend per truck and driver.'), [t('Fuel spend per truck'), t('Card limits per driver')]),
  soon('planned', 'roadflex', 'RoadFlex', 'RoadFlex', 'fuel', 'RF', '#16a34a', t('Fuel card transactions with your RoadFlex key.'), [t('Fuel spend per truck')]),
  soon('planned', 'efs', 'WEX · EFS', 'WEX Inc.', 'fuel', 'EFS', '#d71920', t('Fuel transactions and money codes from EFS cards.'), [t('Fuel spend per truck'), t('Money codes')]),
  soon('planned', 'comdata', 'Comdata', 'Corpay', 'fuel', 'CD', '#0c2340', t('Fuel transactions and Comchecks.'), [t('Fuel spend per truck'), t('Comchecks')]),
  soon('planned', 'tcs', 'TCS Fuel', 'TCS Fuel', 'fuel', 'TCS', '#f7941d', t('Fuel transactions from TCS cards.'), [t('Fuel spend per truck')]),

  // Tolls & mileage
  soon('planned', 'bestpass', 'Bestpass', 'Bestpass', 'tolls', 'BP', '#00205b', t('Toll charges matched to each truck and load.'), [t('Tolls per truck and per load'), t('Toll costs in your reports')]),
  soon('planned', 'prepass', 'PrePass', 'PrePass', 'tolls', 'PP', '#0070b8', t('Toll and weigh-station bypass data per truck.'), [t('Tolls per truck')]),
  soon('planned', 'tollguru', 'TollGuru', 'TollGuru', 'tolls', 'TG', '#ff6b00', t('Toll cost estimates for a lane before you book it.'), [t('Toll estimate on each load')]),
  soon('planned', 'pcmiler', 'PC*MILER', 'Trimble Maps', 'tolls', 'PC', '#00447c', t('Industry-standard practical miles and truck routes.'), [t('PC*MILER miles on loads'), t('Truck-legal routes on the map')]),

  // Accounting
  {
    id: 'quickbooks', kind: 'quickbooks', name: 'QuickBooks Online', maker: 'Intuit', category: 'accounting', tile: 'qb', tint: '#2ca01c',
    blurb: t('Invoices you send appear in QuickBooks; when they’re paid there, the load turns paid here.'),
    does: [t('Each invoice sent from HaulPanel is created in QuickBooks with the same number'), t('Payments recorded in QuickBooks mark the load paid (checked every 4 hours)')],
    reads: [t('Customers and invoices (create and read)'), t('Payments (read)')],
    pending: t('We’re finishing the QuickBooks connection. Until then, Reports → Export works with QuickBooks import.'),
  },
  soon('planned', 'xero', 'Xero', 'Xero', 'accounting', 'X', '#13b5ea', t('Invoices to Xero and payments back to HaulPanel.'), [t('Invoices created in Xero'), t('Paid loads marked paid')]),
  soon('planned', 'freshbooks', 'FreshBooks', 'FreshBooks', 'accounting', 'FB', '#0075dd', t('Invoices to FreshBooks and payments back.'), [t('Invoices created in FreshBooks'), t('Paid loads marked paid')]),

  // Payments
  soon('planned', 'stripe', 'Stripe', 'Stripe', 'payments', 'S', '#635bff', t('Let brokers and shippers pay your invoices by card or ACH.'), [t('“Pay now” link on every invoice'), t('Paid loads marked paid automatically')]),
  soon('planned', 'relay', 'Relay Payments', 'Relay', 'payments', 'R', '#ff5a1f', t('Lumper and fuel payment codes for a load.'), [t('Lumper payments attached to the load')]),
  soon('planned', 'bill', 'BILL', 'BILL', 'payments', 'B', '#ff6a00', t('Pay carriers and vendors from your BILL account.'), [t('Carrier pay sent from HaulPanel')]),

  // Compliance & vetting
  {
    id: 'fmcsa', kind: 'fmcsa', name: t('FMCSA checks'), maker: t('Built into HaulPanel'), category: 'vetting', tile: 'DOT', tint: '#1e3a8a',
    blurb: t('Authority, insurance, age and revocations of any MC — checked as you type it on a load or carrier.'),
    does: [t('MC / DOT lookup with authority status'), t('Insurance and bond on file'), t('Warnings for new or revoked authority'), t('Daily list of new MCs (New MC leads)')],
    reads: [t('Public FMCSA data only')],
  },
  soon('planned', 'highway', 'Highway', 'Highway', 'vetting', 'H', '#0f172a', t('Carrier identity and fraud checks before you book.'), [t('Identity and fraud alerts on carriers'), t('Onboarding status on the carrier')]),
  soon('planned', 'mycarrierpackets', 'MyCarrierPackets', 'MyCarrierPackets', 'vetting', 'MCP', '#1b75bb', t('Carrier packets and monitoring.'), [t('Carrier packet on the carrier'), t('Insurance change alerts')]),
  soon('planned', 'rmis', 'RMIS', 'Truckstop', 'vetting', 'RM', '#00558c', t('Carrier onboarding and compliance monitoring.'), [t('Onboarding status'), t('Compliance alerts')]),
  soon('planned', 'carrierassure', 'Carrier Assure', 'Carrier Assure', 'vetting', 'CA', '#00a3ad', t('Carrier risk scores.'), [t('Risk score on the carrier')]),
  soon('planned', 'saferwatch', 'SaferWatch', 'SaferWatch', 'vetting', 'SW', '#d62828', t('Carrier monitoring and alerts.'), [t('Authority and insurance change alerts')]),

  // Insurance
  soon('planned', 'nextins', 'NEXT Insurance', 'NEXT', 'insurance', 'N', '#2f80ed', t('Business insurance for dispatch companies, quoted online.'), [t('General liability and E&O quotes')]),
  soon('planned', 'coverwhale', 'Cover Whale', 'Cover Whale', 'insurance', 'CW', '#0077c8', t('Truck insurance quotes for your carriers.'), [t('Auto liability and cargo quotes')]),
  soon('planned', 'reliance', 'Reliance Partners', 'Reliance Partners', 'insurance', 'RP', '#14213d', t('Truck insurance for new and growing carriers.'), [t('Quotes for your carriers')]),
  soon('planned', 'luckytruck', 'LuckyTruck', 'LuckyTruck', 'insurance', 'LT', '#f59e0b', t('Truck insurance for new authorities.'), [t('Quotes for your carriers')]),

  // Rate data
  soon('planned', 'sonar', 'SONAR', 'FreightWaves', 'rates', 'SO', '#0a2540', t('Market rates and capacity by lane.'), [t('Market rate next to each offer')]),
  soon('planned', 'greenscreens', 'Greenscreens.ai', 'Greenscreens.ai', 'rates', 'GS', '#00a86b', t('AI rate predictions for a lane.'), [t('Predicted buy / sell rate on each load')]),

  // Email, SMS & phone
  soon('planned', 'gmail', 'Gmail', 'Google', 'comms', 'Gm', '#ea4335', t('Send invoices and rate cons from your own Gmail; rate cons you receive become loads.'), [t('Emails go from your address'), t('Rate cons from your inbox become loads')], [t('Send email'), t('Read only messages with rate cons — with your permission')]),
  soon('planned', 'outlook', 'Outlook · Microsoft 365', 'Microsoft', 'comms', 'Ol', '#0078d4', t('Send from your Outlook address; rate cons you receive become loads.'), [t('Emails go from your address'), t('Rate cons from your inbox become loads')], [t('Send email'), t('Read only messages with rate cons — with your permission')]),
  soon('planned', 'twilio', 'SMS · Twilio', 'Twilio', 'comms', 'SMS', '#f22f46', t('Text drivers and brokers from HaulPanel.'), [t('Load details to the driver by SMS'), t('Check calls by text')]),
  soon('planned', 'ringcentral', 'RingCentral', 'RingCentral', 'comms', 'RC', '#ff8800', t('Call and log calls with brokers from the load.'), [t('Click to call'), t('Calls logged on the load')]),

  // E-signature
  soon('planned', 'docusign', 'DocuSign', 'DocuSign', 'docs', 'DS', '#4c00ff', t('Carrier agreements and rate cons signed online.'), [t('Send a rate con for signature'), t('Signed copy saved on the load')]),
  soon('planned', 'boldsign', 'BoldSign', 'Syncfusion', 'docs', 'BS', '#e8562a', t('Low-cost e-signature for dispatch agreements.'), [t('Dispatch agreements signed online')]),

  // Drivers
  {
    id: 'telegram', kind: 'telegram', name: t('Driver app on Telegram'), maker: t('Built into HaulPanel'), category: 'drivers', tile: '✈', tint: '#229ed9',
    blurb: t('Drivers share their location and send BOL / POD photos from Telegram — no app to install.'),
    does: [t('Live location from the driver’s phone when a truck has no ELD'), t('BOL and POD photos go straight onto the load'), t('The driver marks the load loaded or delivered')],
    reads: [t('Only what the driver chooses to share')],
  },

  // Automation
  soon('planned', 'zapier', 'Zapier', 'Zapier', 'automation', 'Z', '#ff4f00', t('Connect HaulPanel to 7,000+ apps — new load, status change, invoice paid.'), [t('Triggers: load added, status changed, invoice paid'), t('Actions: add a load, add a carrier')]),
  soon('planned', 'make', 'Make', 'Make', 'automation', 'Mk', '#6d00cc', t('Automate HaulPanel with Make scenarios.'), [t('Triggers and actions like Zapier')]),
]

/** A connect hub: one integration that reaches many companies. */
const hub = (kind: 'requested' | 'planned', id: string, name: string, maker: string, tile: string, tint: string, reaches: string, blurb: string, does: string[]): App =>
  ({ ...soon(kind, id, name, maker, 'hubs', tile, tint, blurb, does, [t('Only the accounts you choose to connect through it')]), reaches })

const MORE: App[] = [
  // Connect hubs — one integration, many companies
  hub('planned', 'terminal', 'Terminal', 'Terminal (YC)', 'Tm', '#111827', t('Hundreds of ELD and telematics brands'), t('The “Plaid for telematics”: one connection reaches Samsara, Motive, Geotab, Omnitracs and hundreds of smaller ELDs.'), [t('Your carriers connect any ELD with one consent link'), t('Locations, HOS and vehicles in one format'), t('No separate partner deal with each ELD')]),
  hub('requested', 'truckercloud', 'TruckerCloud', 'TruckerCloud', 'TC', '#0ea5e9', t('40+ ELD brands'), t('ELD data from 40+ providers through one API — used by insurers and brokers.'), [t('Carrier consent once, data from their ELD'), t('Locations and HOS')]),
  hub('planned', 'catena', 'Catena Telematics', 'Catena Clearing (formerly Axle)', 'Ca', '#4f46e5', t('380 ELD providers'), t('One telematics API across 380 ELD providers, built to verify carriers’ real ELD data.'), [t('Locations, HOS and vehicles from 380 ELDs'), t('One consent from the carrier'), t('ELD data that can’t be faked — useful against fraud')]),
  hub('planned', 'pathstack', 'PathStack', 'PathStack.io', 'PS', '#0f766e', t('Tracking platforms and ELDs'), t('Single API for location data from connected assets on any tracking platform.'), [t('Truck locations from many tracking platforms')]),
  hub('planned', 'loadboardnetwork', 'LoadBoard Network', 'LoadBoard Network', 'LBN', '#1e40af', t('123Loadboard, Trucker Path, HaulPay, dexFreight and more'), t('Post a load once and it goes to many load boards at the same time.'), [t('One post to dozens of load boards'), t('Carrier calls and replies back in one place')]),
  hub('planned', 'zapier', 'Zapier', 'Zapier', 'Z', '#ff4f00', t('8,000+ apps, incl. Samsara and Motive'), t('Zapier’s MCP server lets HaulPanel’s AI take actions in 8,000+ apps you connect in Zapier.'), [t('Your Zapier apps as tools for HaulPanel’s AI'), t('Triggers: load added, status changed, invoice paid'), t('Actions: add a load, add a carrier')]),
  hub('planned', 'make', 'Make', 'Make', 'Mk', '#6d00cc', t('2,000+ apps'), t('Run your Make scenarios from HaulPanel and its AI.'), [t('Make scenarios as tools for HaulPanel’s AI')]),
  hub('planned', 'pipedream', 'Pipedream Connect', 'Pipedream', 'Pd', '#22c55e', t('3,000+ APIs'), t('One connection layer for 3,000+ APIs with sign-in handled for you — Gmail, QuickBooks, Stripe, Slack and more.'), [t('Connect accounts with their own sign-in'), t('Each connected app becomes a tool for HaulPanel’s AI')]),
  hub('planned', 'composio', 'Composio', 'Composio', 'Co', '#0f172a', t('1,000+ apps for AI agents'), t('Ready-made, signed-in tools for AI agents across 1,000+ apps.'), [t('Gmail, Outlook, QuickBooks, Stripe, DocuSign and more as AI tools')]),
  hub('planned', 'merge', 'Merge', 'Merge API', 'Me', '#000000', t('QuickBooks, Xero, NetSuite, FreshBooks and more'), t('One accounting API for every accounting system your carriers use.'), [t('Invoices and payments in any accounting system')]),
  hub('planned', 'codat', 'Codat', 'Codat', 'Cd', '#1b1f3b', t('Accounting, banking and commerce systems'), t('Accounting and banking data from many systems through one API.'), [t('Invoices and payments in any accounting system')]),
  hub('planned', 'rutter', 'Rutter', 'Rutter', 'Ru', '#0b0b0b', t('Accounting and commerce platforms'), t('Unified accounting and commerce API.'), [t('Invoices and payments in any accounting system')]),
  hub('planned', 'nylas', 'Nylas', 'Nylas', 'Ny', '#1d4ed8', t('Gmail, Outlook, Exchange, IMAP'), t('Every mailbox through one API: send from your own address, rate cons in your inbox become loads.'), [t('Emails go from your own address'), t('Rate cons from your inbox become loads')]),

  // More companies with their own MCP servers or APIs
  soon('planned', 'paypal', 'PayPal', 'PayPal', 'payments', 'PP', '#003087', t('Send invoices brokers can pay with PayPal; payments mark loads paid.'), [t('PayPal invoices'), t('Paid loads marked paid')]),
  soon('planned', 'square', 'Square', 'Block', 'payments', 'Sq', '#111111', t('Square invoices and payments.'), [t('Square invoices'), t('Paid loads marked paid')]),
  soon('planned', 'plaid', 'Plaid', 'Plaid', 'payments', 'Pl', '#111111', t('See incoming broker payments in your bank account and match them to loads.'), [t('Bank deposits matched to invoices'), t('Paid loads marked paid')]),
  soon('planned', 'gdrive', 'Google Drive & Sheets', 'Google', 'docs', 'GD', '#0f9d58', t('Save rate cons, BOLs and PODs to Drive; export loads to a live Sheet.'), [t('Documents saved to Drive folders'), t('Loads in a Google Sheet that stays current')]),
  soon('planned', 'flexport', 'Flexport', 'Flexport', 'brokers', 'Fx', '#0b1f3a', t('Quote, book and track freight on Flexport.'), [t('Quotes and bookings'), t('Shipment tracking')]),
  soon('planned', 'shipwell', 'Shipwell', 'Shipwell', 'brokers', 'Sw', '#2b59c3', t('Shipments, carriers and invoices from shippers who use Shipwell.'), [t('Tenders from Shipwell shippers'), t('Status and invoices back')]),
]

/** Sites (for logos), official MCP servers, and the hubs that reach each company. */
const META: Record<string, Partial<App>> = {
  samsara: { domain: 'samsara.com', mcp: 'mcp.samsara.com', via: [...ELD_HUBS, 'zapier'] },
  motive: { domain: 'gomotive.com', mcp: 'mcp.us.gomotive.com', via: [...ELD_HUBS, 'zapier'] },
  geotab: { domain: 'geotab.com', mcp: 'mcp.geotab.com', via: ELD_HUBS },
  verizon: { domain: 'verizonconnect.com', via: ELD_HUBS }, omnitracs: { domain: 'omnitracs.com', via: ELD_HUBS },
  peoplenet: { domain: 'trimble.com', via: ELD_HUBS }, platformscience: { domain: 'platformscience.com', via: ELD_HUBS },
  isaac: { domain: 'isaacinstruments.com', via: ELD_HUBS }, eroad: { domain: 'eroad.com', via: ELD_HUBS },
  zonar: { domain: 'zonarsystems.com', via: ELD_HUBS }, teletrac: { domain: 'teletracnavman.com', via: ELD_HUBS },
  aggregator: { domain: 'withterminal.com' },
  dat: { domain: 'dat.com' }, '123lb': { domain: '123loadboard.com', via: ['loadboardnetwork'] }, directfreight: { domain: 'directfreight.com' },
  truckstop: { domain: 'truckstop.com', mcp: 'mcp.truckstop.com' }, truckerpath: { domain: 'truckerpath.com', via: ['loadboardnetwork'] },
  chrobinson: { domain: 'chrobinson.com' }, uberfreight: { domain: 'uberfreight.com' }, flexport: { domain: 'flexport.com', mcp: 'Flexport MCP' }, shipwell: { domain: 'shipwell.com', mcp: 'Shipwell MCP' },
  otr: { domain: 'otrsolutions.com' }, apex: { domain: 'apexcapitalcorp.com' }, haulpay: { domain: 'haulpay.io' }, rts: { domain: 'rtsfinancial.com' },
  triumph: { domain: 'triumph.io' }, tafs: { domain: 'tafs.com' }, ecapital: { domain: 'ecapital.com' }, denim: { domain: 'denim.com' },
  atob: { domain: 'atob.com' }, coast: { domain: 'coastpay.com' }, roadflex: { domain: 'roadflex.com' }, efs: { domain: 'wexinc.com' }, comdata: { domain: 'comdata.com' }, tcs: { domain: 'tcsfuel.com' },
  bestpass: { domain: 'bestpass.com' }, prepass: { domain: 'prepass.com' }, tollguru: { domain: 'tollguru.com' }, pcmiler: { domain: 'maps.trimble.com' },
  quickbooks: { domain: 'quickbooks.intuit.com', mcp: 'Intuit QuickBooks MCP', via: ACCT_HUBS }, xero: { domain: 'xero.com', mcp: 'Xero MCP', via: ACCT_HUBS }, freshbooks: { domain: 'freshbooks.com', via: ACCT_HUBS },
  stripe: { domain: 'stripe.com', mcp: 'mcp.stripe.com', via: SAAS_HUBS }, paypal: { domain: 'paypal.com', mcp: 'mcp.paypal.com', via: SAAS_HUBS }, square: { domain: 'squareup.com', mcp: 'mcp.squareup.com', via: SAAS_HUBS },
  plaid: { domain: 'plaid.com', mcp: 'Plaid MCP' }, relay: { domain: 'relaypayments.com' }, bill: { domain: 'bill.com', via: SAAS_HUBS },
  fmcsa: { domain: 'fmcsa.dot.gov' },
  highway: { domain: 'highway.com' }, mycarrierpackets: { domain: 'mycarrierpackets.com' }, rmis: { domain: 'rmis.com' }, carrierassure: { domain: 'carrierassure.com' }, saferwatch: { domain: 'saferwatch.com' },
  nextins: { domain: 'nextinsurance.com' }, coverwhale: { domain: 'coverwhale.com' }, reliance: { domain: 'reliancepartners.com' }, luckytruck: { domain: 'luckytruck.com' },
  sonar: { domain: 'freightwaves.com' }, greenscreens: { domain: 'greenscreens.ai' },
  gmail: { domain: 'gmail.com', mcp: 'gmailmcp.googleapis.com', via: MAIL_HUBS }, outlook: { domain: 'outlook.com', via: MAIL_HUBS },
  twilio: { domain: 'twilio.com', via: SAAS_HUBS }, ringcentral: { domain: 'ringcentral.com', via: SAAS_HUBS },
  docusign: { domain: 'docusign.com', mcp: 'mcp.docusign.com', via: SAAS_HUBS }, boldsign: { domain: 'boldsign.com' }, gdrive: { domain: 'drive.google.com', mcp: 'Google Workspace MCP', via: SAAS_HUBS },
  telegram: { domain: 'telegram.org' },
  terminal: { domain: 'withterminal.com' }, truckercloud: { domain: 'truckercloud.com' }, catena: { domain: 'catenatelematics.com' }, pathstack: { domain: 'pathstack.io' }, loadboardnetwork: { domain: 'loadboardnetwork.com' },
  zapier: { domain: 'zapier.com', mcp: 'Zapier MCP' }, make: { domain: 'make.com', mcp: 'Make MCP' }, pipedream: { domain: 'pipedream.com', mcp: 'Pipedream MCP' }, composio: { domain: 'composio.dev', mcp: 'Composio MCP' },
  merge: { domain: 'merge.dev' }, codat: { domain: 'codat.io' }, rutter: { domain: 'rutter.com' }, nylas: { domain: 'nylas.com' },
}

export const APPS: App[] = [...BASE, ...MORE]
  // The old “Terminal · TruckerCloud” card is replaced by the two hubs; Zapier / Make move to the hubs.
  .filter((a) => !(a.id === 'aggregator' || (a.category === 'automation' && (a.id === 'zapier' || a.id === 'make'))))
  .map((a) => ({ ...a, ...META[a.id] }))
export const appById = (id: string) => APPS.find((a) => a.id === id)


/** Companies whose logo is in /logos (downloaded once from their site icon; the others show their initials). */
export const LOGOS = new Set('123lb,apex,atob,bestpass,bill,boldsign,carrierassure,catena,chrobinson,coast,codat,comdata,composio,coverwhale,dat,denim,directfreight,docusign,ecapital,efs,eroad,flexport,fmcsa,freshbooks,gdrive,gmail,greenscreens,haulpay,highway,isaac,luckytruck,make,merge,motive,nextins,otr,outlook,pathstack,paypal,pcmiler,peoplenet,pipedream,plaid,platformscience,prepass,quickbooks,relay,reliance,rmis,roadflex,rutter,samsara,shipwell,sonar,stripe,tafs,tcs,telegram,teletrac,terminal,tollguru,triumph,truckercloud,truckerpath,truckstop,twilio,uberfreight,verizon,xero,zapier,zonar'.split(','))

/**
 * Companies with an app on Zapier (zapier.com/apps/<app>, checked 2026-11-25): the owner connects their own Zapier
 * once (Integrations → Zapier) and turns on that app's actions there; HaulPanel's AI then works in it.
 */
export const ON_ZAPIER = new Set(['samsara', 'motive', 'quickbooks', 'xero', 'freshbooks', 'stripe', 'paypal', 'square', 'gmail', 'outlook', 'gdrive', 'docusign', 'boldsign', 'twilio', 'ringcentral'])
