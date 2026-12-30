/**
 * Smart Campus MongoDB setup. Run from the repository root with:
 *   node nosql/mongo_demo.js
 * It loads app/.env, then uses MONGO_URI / MONGO_DB just like app/server.js.
 */
const path = require('node:path');
const { createRequire } = require('node:module');
const appRequire = createRequire(path.join(__dirname, '..', 'app', 'package.json'));
const appEnvPath = path.join(__dirname, '..', 'app', '.env');

try {
  appRequire('dotenv').config({ path: appEnvPath });
} catch (error) {
  if (error.code !== 'MODULE_NOT_FOUND') throw error;
}

const { MongoClient } = appRequire('mongodb');
const mongoUri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017';
const mongoDbName = process.env.MONGO_DB || 'smart_campus_nosql';
const print = (value = '') => console.log(value);
const printjson = (value) => console.dir(value, { depth: null, colors: false });

async function main() {
  const client = new MongoClient(mongoUri, { serverSelectionTimeoutMS: 8000 });
  try {
    await client.connect();
    const db = client.db(mongoDbName);
    const maintenance = db.collection('maintenance_reports');
    const equipment = db.collection('equipment');
    print(`Connected to MongoDB database: ${mongoDbName}`);

print("============================================================================");
print("1. INITIALIZING & CLEANING COLLECTIONS");
print("============================================================================");

const maintenanceDelete = await maintenance.deleteMany({});
print(`Cleared maintenance_reports (${maintenanceDelete.deletedCount} prior documents).`);

print("\n============================================================================");
print("2. INSERTING 15 SEMI-STRUCTURED MAINTENANCE & INSPECTION DOCUMENTS");
print("============================================================================");

const maintenanceDocuments = [
  {
    report_id: "MR-2026-001",
    resource_id: 1,
    resource_code: "LAB-CMP-01",
    equipment_name: "Computer Lab 1",
    category: "Labs",
    severity: "Low",
    status: "Completed",
    inspection_date: new Date("2026-11-15T13:00:00Z"),
    technician: {
      name: "Ramesh Yadav",
      staff_id: "TECH-09",
      certification: "Campus IT Systems Technician"
    },
    sensor_telemetry: {
      workstations_checked: 60,
      avg_boot_time_sec: 14.2,
      avg_cpu_temp_celsius: 46.5
    },
    checklist: [
      { check_item: "Lab PC SSD health and upgrade check", passed: true, notes: "Replaced 2 slow HDDs with NVMe SSDs and re-imaged OS." },
      { check_item: "Ethernet jack connectivity check", passed: true, notes: "All 60 benches verified on campus LAN." },
      { check_item: "UPS backup battery test", passed: true, notes: "Hold time within normal spec." }
    ],
    parts_replaced: [
      { part_name: "512GB NVMe SSD", part_code: "SSD-NVME-512", unit_cost: 42.00, quantity: 2 }
    ],
    total_cost_usd: 120.00,
    downtime_hours: 4.0,
    next_inspection_date: new Date("2027-02-15T00:00:00Z")
  },
  {
    report_id: "MR-2026-002",
    resource_id: 5,
    resource_code: "LAB-ROB-01",
    equipment_name: "Robotics Lab",
    category: "Labs",
    severity: "Critical",
    status: "In_Progress",
    inspection_date: new Date("2026-11-28T10:00:00Z"),
    technician: {
      name: "Ganesh Patil",
      staff_id: "TECH-11",
      certification: "Lab Robotics & Automation Tech"
    },
    sensor_telemetry: {
      bench_power_voltage_v: 23.8,
      e_stop_latency_ms: 210,
      workbench_units_checked: 8
    },
    checklist: [
      { check_item: "Servo arm joint calibration", passed: false, notes: "Bench 2 actuator drift exceeds tolerance; recalibration in progress." },
      { check_item: "Emergency-stop switch circuit test", passed: true, notes: "All E-stop switches trip within 250ms." },
      { check_item: "24V DC bench power supply check", passed: true, notes: "Voltage output steady." }
    ],
    parts_replaced: [
      { part_name: "High-Torque Servo Motor Replacement", part_code: "SRV-HT-24V", unit_cost: 95.00, quantity: 1 }
    ],
    total_cost_usd: 145.00,
    downtime_hours: 12.0,
    next_inspection_date: new Date("2026-12-15T00:00:00Z")
  },
  {
    report_id: "MR-2026-003",
    resource_id: 3,
    resource_code: "LAB-AID-01",
    equipment_name: "AI & Data Science Lab",
    category: "Labs",
    severity: "Medium",
    status: "Completed",
    inspection_date: new Date("2026-11-10T09:30:00Z"),
    technician: {
      name: "Ramesh Yadav",
      staff_id: "TECH-09",
      certification: "Campus IT Systems Technician"
    },
    sensor_telemetry: {
      workstations_checked: 40,
      peak_temp_celsius: 71.0,
      fan_noise_db: 38.5
    },
    checklist: [
      { check_item: "Workstation cooling fan cleaning", passed: true, notes: "Cleared dust filters across all 40 towers." },
      { check_item: "GPU driver & Python environment update", passed: true, notes: "Updated drivers and verified CUDA toolkit." },
      { check_item: "UPS rack temperature check", passed: true, notes: "Within safe range." }
    ],
    parts_replaced: [
      { part_name: "120mm PWM Case Cooling Fan", part_code: "FAN-120-PWM", unit_cost: 12.00, quantity: 3 }
    ],
    total_cost_usd: 65.00,
    downtime_hours: 3.5,
    next_inspection_date: new Date("2027-02-10T00:00:00Z")
  },
  {
    report_id: "MR-2026-004",
    resource_id: 12,
    resource_code: "AV-PRJ-02",
    equipment_name: "Portable Projector 2",
    category: "Projectors & Displays",
    severity: "High",
    status: "Open",
    inspection_date: new Date("2026-11-29T11:00:00Z"),
    technician: {
      name: "Suresh Babu",
      staff_id: "TECH-10",
      certification: "AV & Display Equipment Technician"
    },
    sensor_telemetry: {
      lamp_hours: 3840,
      measured_lumens: 1620,
      exhaust_temp_celsius: 68.0
    },
    checklist: [
      { check_item: "Projector lamp bulb brightness check", passed: false, notes: "Dim output and amber lamp warning; replacement bulb on order." },
      { check_item: "Wireless HDMI dongle pairing check", passed: true, notes: "Connects reliably." },
      { check_item: "Air intake dust filter check", passed: true, notes: "Cleaned and ready for bulb swap." }
    ],
    parts_replaced: [
      { part_name: "Replacement Projector Lamp Module", part_code: "PRJ-LMP-UHP", unit_cost: 85.00, quantity: 1 }
    ],
    total_cost_usd: 110.00,
    downtime_hours: 6.0,
    next_inspection_date: new Date("2026-12-12T00:00:00Z")
  },
  {
    report_id: "MR-2026-005",
    resource_id: 22,
    resource_code: "KIT-ARD-01",
    equipment_name: "Arduino & Sensor Kit",
    category: "Hardware & Media Kits",
    severity: "Medium",
    status: "In_Progress",
    inspection_date: new Date("2026-11-27T14:00:00Z"),
    technician: {
      name: "Suresh Babu",
      staff_id: "TECH-10",
      certification: "Electronics Lab Technician"
    },
    sensor_telemetry: {
      ultrasonic_error_cm: 3.4,
      dht22_temp_offset_c: 0.4,
      kit_components_counted: 28
    },
    checklist: [
      { check_item: "Ultrasonic sensor distance calibration", passed: false, notes: "HC-SR04 module reading ~3cm off; replacing sensor module." },
      { check_item: "USB Type-B cable continuity check", passed: false, notes: "Loose connector; swapping cable." },
      { check_item: "Breadboard & jumper wire inventory", passed: true, notes: "All jumper wires verified." }
    ],
    parts_replaced: [
      { part_name: "HC-SR04 Ultrasonic Sensor Module", part_code: "SEN-HCSR04", unit_cost: 4.50, quantity: 2 },
      { part_name: "USB-A to USB-B Cable (1m)", part_code: "CBL-USBB-1M", unit_cost: 5.00, quantity: 1 }
    ],
    total_cost_usd: 30.00,
    downtime_hours: 2.5,
    next_inspection_date: new Date("2026-12-10T00:00:00Z")
  },
  {
    report_id: "MR-2026-006",
    resource_id: 2,
    resource_code: "LAB-CMP-02",
    equipment_name: "Computer Lab 2",
    category: "Labs",
    severity: "Low",
    status: "Completed",
    inspection_date: new Date("2026-11-04T11:00:00Z"),
    technician: {
      name: "Ramesh Yadav",
      staff_id: "TECH-09",
      certification: "Campus IT Systems Technician"
    },
    sensor_telemetry: {
      workstations_checked: 60,
      peripherals_replaced: 4,
      active_lan_ports: 60
    },
    checklist: [
      { check_item: "Keyboard and mouse inspection", passed: true, notes: "Replaced 2 worn keyboards and 2 optical mice." },
      { check_item: "Monitor display & HDMI cable check", passed: true, notes: "All displays crisp with no flicker." }
    ],
    parts_replaced: [
      { part_name: "Wired USB Keyboard & Mouse Set", part_code: "PER-KM-USB", unit_cost: 18.00, quantity: 2 }
    ],
    total_cost_usd: 56.00,
    downtime_hours: 2.0,
    next_inspection_date: new Date("2027-02-04T00:00:00Z")
  },
  {
    report_id: "MR-2026-007",
    resource_id: 4,
    resource_code: "LAB-IOT-01",
    equipment_name: "Electronics & IoT Lab",
    category: "Labs",
    severity: "Medium",
    status: "Completed",
    inspection_date: new Date("2026-11-12T10:00:00Z"),
    technician: {
      name: "Suresh Babu",
      staff_id: "TECH-10",
      certification: "Electronics Lab Technician"
    },
    sensor_telemetry: {
      dc_benches_checked: 15,
      soldering_stations_ok: 10,
      ground_continuity_ohm: 0.4
    },
    checklist: [
      { check_item: "Bench power supply fuse check", passed: true, notes: "Replaced blown fuse on bench 4." },
      { check_item: "Multimeter probe continuity test", passed: true, notes: "Verified all probe leads." }
    ],
    parts_replaced: [
      { part_name: "Ceramic Fuse 5A 250V (Pack of 5)", part_code: "FUS-5A-CER", unit_cost: 6.00, quantity: 1 }
    ],
    total_cost_usd: 25.00,
    downtime_hours: 1.5,
    next_inspection_date: new Date("2027-02-12T00:00:00Z")
  },
  {
    report_id: "MR-2026-008",
    resource_id: 6,
    resource_code: "RM-AUD-01",
    equipment_name: "Main Auditorium",
    category: "Rooms & Halls",
    severity: "Low",
    status: "Completed",
    inspection_date: new Date("2026-11-08T09:00:00Z"),
    technician: {
      name: "Ramesh Yadav",
      staff_id: "TECH-09",
      certification: "Campus IT Systems Technician"
    },
    sensor_telemetry: {
      ac_vents_checked: 12,
      hdmi_wall_plates_ok: 3,
      podium_mic_signal_db: -18.5
    },
    checklist: [
      { check_item: "Stage lighting dimmer panel check", passed: true, notes: "All scenes switch smoothly." },
      { check_item: "Podium HDMI wall plate test", passed: true, notes: "1080p/4K pass-through verified." }
    ],
    parts_replaced: [],
    total_cost_usd: 40.00,
    downtime_hours: 2.0,
    next_inspection_date: new Date("2027-02-08T00:00:00Z")
  },
  {
    report_id: "MR-2026-009",
    resource_id: 7,
    resource_code: "RM-SEM-01",
    equipment_name: "Seminar Hall A",
    category: "Rooms & Halls",
    severity: "Low",
    status: "Completed",
    inspection_date: new Date("2026-11-03T08:30:00Z"),
    technician: {
      name: "Ramesh Yadav",
      staff_id: "TECH-09",
      certification: "Campus IT Systems Technician"
    },
    sensor_telemetry: {
      projector_lamp_hours: 1120,
      measured_lumens: 3450,
      screen_drop_test: "Nominal"
    },
    checklist: [
      { check_item: "Ceiling projector filter cleaning", passed: true, notes: "Cleaned intake mesh." },
      { check_item: "Keystone and focus alignment", passed: true, notes: "Centered cleanly on screen." }
    ],
    parts_replaced: [],
    total_cost_usd: 30.00,
    downtime_hours: 1.5,
    next_inspection_date: new Date("2027-02-03T00:00:00Z")
  },
  {
    report_id: "MR-2026-010",
    resource_id: 11,
    resource_code: "AV-PRJ-01",
    equipment_name: "Portable Projector 1",
    category: "Projectors & Displays",
    severity: "Low",
    status: "Completed",
    inspection_date: new Date("2026-11-19T14:00:00Z"),
    technician: {
      name: "Suresh Babu",
      staff_id: "TECH-10",
      certification: "AV & Display Equipment Technician"
    },
    sensor_telemetry: {
      lamp_hours: 980,
      measured_lumens: 3200,
      exhaust_temp_celsius: 52.0
    },
    checklist: [
      { check_item: "Dust filter cleaning", passed: true, notes: "Cleaned and reinstalled." },
      { check_item: "HDMI and VGA port check", passed: true, notes: "Both inputs display cleanly." }
    ],
    parts_replaced: [],
    total_cost_usd: 25.00,
    downtime_hours: 1.0,
    next_inspection_date: new Date("2027-02-19T00:00:00Z")
  },
  {
    report_id: "MR-2026-011",
    resource_id: 15,
    resource_code: "AV-SPK-01",
    equipment_name: "Portable Bluetooth Speaker",
    category: "Speakers & Mics",
    severity: "Low",
    status: "Completed",
    inspection_date: new Date("2026-11-11T10:30:00Z"),
    technician: {
      name: "Ganesh Patil",
      staff_id: "TECH-11",
      certification: "Audio Systems Technician"
    },
    sensor_telemetry: {
      battery_health_pct: 91.0,
      max_output_watts: 100,
      bluetooth_range_m: 14.5
    },
    checklist: [
      { check_item: "Battery charge-cycle test", passed: true, notes: "Holds full charge for 6+ hours." },
      { check_item: "Bluetooth pairing reset", passed: true, notes: "Cleared old paired devices." }
    ],
    parts_replaced: [],
    total_cost_usd: 20.00,
    downtime_hours: 1.0,
    next_inspection_date: new Date("2027-02-11T00:00:00Z")
  },
  {
    report_id: "MR-2026-012",
    resource_id: 16,
    resource_code: "AV-SPK-02",
    equipment_name: "PA Speaker System",
    category: "Speakers & Mics",
    severity: "Medium",
    status: "Completed",
    inspection_date: new Date("2026-11-14T09:00:00Z"),
    technician: {
      name: "Ganesh Patil",
      staff_id: "TECH-11",
      certification: "Audio Systems Technician"
    },
    sensor_telemetry: {
      noise_floor_db: -64.0,
      channels_tested: 4,
      speaker_impedance_ohm: 8.0
    },
    checklist: [
      { check_item: "Mixer channel noise check", passed: true, notes: "Eliminated buzz on channel 2 by replacing XLR cable." },
      { check_item: "Tripod stand locking pin check", passed: true, notes: "Both stands secure." }
    ],
    parts_replaced: [
      { part_name: "Shielded XLR Audio Cable (5m)", part_code: "CBL-XLR-5M", unit_cost: 16.00, quantity: 1 }
    ],
    total_cost_usd: 36.00,
    downtime_hours: 1.5,
    next_inspection_date: new Date("2027-02-14T00:00:00Z")
  },
  {
    report_id: "MR-2026-013",
    resource_id: 17,
    resource_code: "AV-MIC-01",
    equipment_name: "Wireless Handheld Mic 1",
    category: "Speakers & Mics",
    severity: "Low",
    status: "Completed",
    inspection_date: new Date("2026-11-18T08:00:00Z"),
    technician: {
      name: "Ganesh Patil",
      staff_id: "TECH-11",
      certification: "Audio Systems Technician"
    },
    sensor_telemetry: {
      uhf_signal_strength_pct: 96.0,
      battery_voltage_v: 3.1,
      dropout_count: 0
    },
    checklist: [
      { check_item: "Battery contact cleaning", passed: true, notes: "Cleaned minor oxidation on terminals." },
      { check_item: "UHF channel sync check", passed: true, notes: "No interference detected." }
    ],
    parts_replaced: [
      { part_name: "AA Rechargeable Battery Pack (Pair)", part_code: "BAT-AA-RCH", unit_cost: 10.00, quantity: 1 }
    ],
    total_cost_usd: 22.00,
    downtime_hours: 1.0,
    next_inspection_date: new Date("2027-02-18T00:00:00Z")
  },
  {
    report_id: "MR-2026-014",
    resource_id: 19,
    resource_code: "AV-MIC-03",
    equipment_name: "Collar / Lapel Mic",
    category: "Speakers & Mics",
    severity: "Medium",
    status: "Completed",
    inspection_date: new Date("2026-11-20T09:00:00Z"),
    technician: {
      name: "Ganesh Patil",
      staff_id: "TECH-11",
      certification: "Audio Systems Technician"
    },
    sensor_telemetry: {
      receiver_signal_pct: 92.0,
      battery_voltage_v: 3.0,
      clip_integrity: "Good"
    },
    checklist: [
      { check_item: "Mic battery and receiver check", passed: true, notes: "Replaced transmitter batteries and re-paired receiver." },
      { check_item: "Foam windscreen and lapel clip check", passed: true, notes: "Installed fresh foam windscreen." }
    ],
    parts_replaced: [
      { part_name: "Foam Lapel Windscreen (2-pack)", part_code: "MIC-FOAM-2", unit_cost: 6.00, quantity: 1 }
    ],
    total_cost_usd: 24.00,
    downtime_hours: 1.0,
    next_inspection_date: new Date("2027-02-20T00:00:00Z")
  },
  {
    report_id: "MR-2026-015",
    resource_id: 20,
    resource_code: "KIT-CAM-01",
    equipment_name: "DSLR Camera Kit",
    category: "Hardware & Media Kits",
    severity: "Low",
    status: "Completed",
    inspection_date: new Date("2026-11-05T10:00:00Z"),
    technician: {
      name: "Suresh Babu",
      staff_id: "TECH-10",
      certification: "AV & Display Equipment Technician"
    },
    sensor_telemetry: {
      shutter_count: 14820,
      battery_health_pct: 93.0,
      autofocus_accuracy: "Nominal"
    },
    checklist: [
      { check_item: "DSLR lens cleaning and sensor dusting", passed: true, notes: "Cleaned front glass element and blew out sensor dust." },
      { check_item: "Battery and SD card slot check", passed: true, notes: "Both batteries charge cleanly." }
    ],
    parts_replaced: [
      { part_name: "Microfiber Lens Cleaning Kit", part_code: "OPT-CLN-KIT", unit_cost: 12.00, quantity: 1 }
    ],
    total_cost_usd: 32.00,
    downtime_hours: 1.5,
    next_inspection_date: new Date("2027-02-05T00:00:00Z")
  }
];

const inspectionIssues = {
  1: 'Lab PC SSD upgrade and OS image check',
  2: 'Keyboard/mouse replacement and network port check',
  3: 'Workstation cooling fan cleaning and driver update',
  4: 'Bench power supply fuse replacement and probe check',
  5: 'Servo arm joint calibration and emergency-stop switch check',
  6: 'Stage lighting dimmer check and HDMI wall plate test',
  7: 'Ceiling projector filter cleaning and keystone alignment',
  11: 'Dust filter cleaning and HDMI/VGA port check',
  12: 'Projector lamp bulb replacement and brightness check',
  15: 'Battery charge-cycle check and Bluetooth pairing reset',
  16: 'Mixer channel noise check and XLR cable replacement',
  17: 'Battery contact cleaning and UHF channel sync check',
  19: 'Mic battery and wireless receiver signal check',
  20: 'DSLR lens cleaning, sensor dusting, and battery check',
  22: 'Ultrasonic sensor calibration and USB cable replacement'
};

maintenanceDocuments.forEach((report) => {
  report.resource_name = report.equipment_name;
  report.issue_summary = inspectionIssues[report.resource_id] || 'Scheduled equipment inspection';
  report.created_at = report.inspection_date;
  report.telemetry = report.sensor_telemetry;
});

const insertResult = await maintenance.insertMany(maintenanceDocuments);
print(`Successfully inserted ${insertResult.insertedIds ? Object.keys(insertResult.insertedIds).length : 15} documents into 'maintenance_reports'.`);

// Resource inventory snapshot mirrors the seeded MySQL RESOURCE records (22 resources).
const equipmentDocuments = [
  { resource_id: 1,  resource_code: 'LAB-CMP-01', resource_name: 'Computer Lab 1',             resource_type_id: 1, category: 'Labs',                  location_id: 1,  capacity: 60,  status: 'available',         description: null },
  { resource_id: 2,  resource_code: 'LAB-CMP-02', resource_name: 'Computer Lab 2',             resource_type_id: 1, category: 'Labs',                  location_id: 2,  capacity: 60,  status: 'available',         description: null },
  { resource_id: 3,  resource_code: 'LAB-AID-01', resource_name: 'AI & Data Science Lab',      resource_type_id: 1, category: 'Labs',                  location_id: 3,  capacity: 40,  status: 'available',         description: null },
  { resource_id: 4,  resource_code: 'LAB-IOT-01', resource_name: 'Electronics & IoT Lab',      resource_type_id: 1, category: 'Labs',                  location_id: 4,  capacity: 30,  status: 'available',         description: null },
  { resource_id: 5,  resource_code: 'LAB-ROB-01', resource_name: 'Robotics Lab',               resource_type_id: 1, category: 'Labs',                  location_id: 5,  capacity: 25,  status: 'under_maintenance', description: null },
  { resource_id: 6,  resource_code: 'RM-AUD-01',  resource_name: 'Main Auditorium',            resource_type_id: 2, category: 'Rooms & Halls',         location_id: 6,  capacity: 300, status: 'available',         description: null },
  { resource_id: 7,  resource_code: 'RM-SEM-01',  resource_name: 'Seminar Hall A',             resource_type_id: 2, category: 'Rooms & Halls',         location_id: 7,  capacity: 120, status: 'available',         description: null },
  { resource_id: 8,  resource_code: 'RM-SEM-02',  resource_name: 'Seminar Hall B',             resource_type_id: 2, category: 'Rooms & Halls',         location_id: 8,  capacity: 80,  status: 'available',         description: null },
  { resource_id: 9,  resource_code: 'RM-CNF-01',  resource_name: 'Conference Room 1',          resource_type_id: 2, category: 'Rooms & Halls',         location_id: 9,  capacity: 20,  status: 'available',         description: null },
  { resource_id: 10, resource_code: 'RM-LIB-01',  resource_name: 'Library Study Room 1',       resource_type_id: 2, category: 'Rooms & Halls',         location_id: 10, capacity: 8,   status: 'available',         description: null },
  { resource_id: 11, resource_code: 'AV-PRJ-01',  resource_name: 'Portable Projector 1',       resource_type_id: 3, category: 'Projectors & Displays', location_id: 11, capacity: 1,   status: 'available',         description: 'HDMI / VGA' },
  { resource_id: 12, resource_code: 'AV-PRJ-02',  resource_name: 'Portable Projector 2',       resource_type_id: 3, category: 'Projectors & Displays', location_id: 11, capacity: 1,   status: 'under_maintenance', description: 'HDMI / Wireless' },
  { resource_id: 13, resource_code: 'AV-SBD-01',  resource_name: 'Interactive Smart Board',    resource_type_id: 3, category: 'Projectors & Displays', location_id: 12, capacity: 1,   status: 'retired',           description: 'Touch Display' },
  { resource_id: 14, resource_code: 'AV-SCR-01',  resource_name: 'Foldable Projection Screen', resource_type_id: 3, category: 'Projectors & Displays', location_id: 11, capacity: 1,   status: 'available',         description: '100-inch' },
  { resource_id: 15, resource_code: 'AV-SPK-01',  resource_name: 'Portable Bluetooth Speaker', resource_type_id: 4, category: 'Speakers & Mics',       location_id: 11, capacity: 1,   status: 'available',         description: 'Battery / 100W' },
  { resource_id: 16, resource_code: 'AV-SPK-02',  resource_name: 'PA Speaker System',          resource_type_id: 4, category: 'Speakers & Mics',       location_id: 13, capacity: 1,   status: 'available',         description: 'Dual Speaker + Stand' },
  { resource_id: 17, resource_code: 'AV-MIC-01',  resource_name: 'Wireless Handheld Mic 1',    resource_type_id: 4, category: 'Speakers & Mics',       location_id: 11, capacity: 1,   status: 'available',         description: 'UHF Wireless' },
  { resource_id: 18, resource_code: 'AV-MIC-02',  resource_name: 'Wireless Handheld Mic 2',    resource_type_id: 4, category: 'Speakers & Mics',       location_id: 11, capacity: 1,   status: 'available',         description: 'UHF Wireless' },
  { resource_id: 19, resource_code: 'AV-MIC-03',  resource_name: 'Collar / Lapel Mic',         resource_type_id: 4, category: 'Speakers & Mics',       location_id: 11, capacity: 1,   status: 'available',         description: 'Clip-on Wireless' },
  { resource_id: 20, resource_code: 'KIT-CAM-01', resource_name: 'DSLR Camera Kit',            resource_type_id: 5, category: 'Hardware & Media Kits', location_id: 14, capacity: 1,   status: 'available',         description: 'Camera + Lens + Bag' },
  { resource_id: 21, resource_code: 'KIT-TRP-01', resource_name: 'Tripod Stand',               resource_type_id: 5, category: 'Hardware & Media Kits', location_id: 14, capacity: 1,   status: 'available',         description: 'Adjustable' },
  { resource_id: 22, resource_code: 'KIT-ARD-01', resource_name: 'Arduino & Sensor Kit',       resource_type_id: 5, category: 'Hardware & Media Kits', location_id: 15, capacity: 1,   status: 'under_maintenance', description: 'Complete Starter Kit' }
].map((item) => ({ ...item, equipment_name: item.resource_name, source_table: 'RESOURCE', synced_at: new Date() }));

const equipmentDelete = await equipment.deleteMany({});
print(`Cleared equipment (${equipmentDelete.deletedCount} prior documents).`);
await equipment.createIndex({ resource_id: 1 }, { unique: true });
await equipment.createIndex({ resource_code: 1 }, { unique: true });
const equipmentInsert = await equipment.insertMany(equipmentDocuments);
await maintenance.createIndex({ report_id: 1 }, { unique: true });
print(`Inserted ${Object.keys(equipmentInsert.insertedIds).length} equipment documents.`);

print("\n============================================================================");
print("3. READ AND AGGREGATION VERIFICATION");
print("============================================================================");

// --- READ 1: Active / Critical Incidents ---
print("\n>>> READ 1: Active High or Critical severity maintenance reports (In_Progress / Open):");
const activeHighSeverity = await maintenance.find(
  {
    severity: { $in: ["High", "Critical"] },
    status: { $in: ["In_Progress", "Open"] }
  },
  { report_id: 1, resource_code: 1, equipment_name: 1, severity: 1, status: 1, total_cost_usd: 1, "technician.name": 1 }
).toArray();
printjson(activeHighSeverity);

// --- READ 2: Expensive Reports (> $200) ---
print("\n>>> READ 2: High-Expense Reports (total_cost_usd > 200.00):");
const highCostReports = await maintenance.find(
  { total_cost_usd: { $gt: 200.00 } },
  { report_id: 1, resource_code: 1, equipment_name: 1, category: 1, total_cost_usd: 1, parts_replaced: 1 }
).toArray();
printjson(highCostReports);

print("\n============================================================================");
print("4. MONGODB AGGREGATION PIPELINE ($group): Category Maintenance Cost & Downtime Analysis");
print("============================================================================");

const categoryAnalysisPipeline = [
  {
    $match: {
      total_cost_usd: { $gt: 0 }
    }
  },
  {
    $group: {
      _id: "$category",
      total_incident_count: { $sum: 1 },
      total_maintenance_expenditure_usd: { $sum: "$total_cost_usd" },
      avg_maintenance_cost_usd: { $avg: "$total_cost_usd" },
      total_downtime_hours: { $sum: "$downtime_hours" },
      avg_downtime_hours: { $avg: "$downtime_hours" },
      high_critical_incidents: {
        $sum: {
          $cond: [{ $in: ["$severity", ["High", "Critical"]] }, 1, 0]
        }
      }
    }
  },
  {
    $project: {
      _id: 0,
      equipment_category: "$_id",
      total_incident_count: 1,
      total_maintenance_expenditure_usd: { $round: ["$total_maintenance_expenditure_usd", 2] },
      avg_maintenance_cost_usd: { $round: ["$avg_maintenance_cost_usd", 2] },
      total_downtime_hours: { $round: ["$total_downtime_hours", 1] },
      avg_downtime_hours: { $round: ["$avg_downtime_hours", 1] },
      high_critical_incidents: 1
    }
  },
  {
    $sort: { total_maintenance_expenditure_usd: -1 }
  }
];

const aggregationResults = await maintenance.aggregate(categoryAnalysisPipeline).toArray();
print(">>> AGGREGATION OUTPUT ($group by category):");
printjson(aggregationResults);

print("\n============================================================================");
print("NOSQL SETUP COMPLETED SUCCESSFULLY");
print(`maintenance_reports: ${await maintenance.countDocuments({})} documents`);
print(`equipment: ${await equipment.countDocuments({})} documents`);
print('Equipment resource codes:');
printjson(await equipment.find({}, { projection: { _id: 0, resource_code: 1 } }).sort({ resource_id: 1 }).toArray());
print("============================================================================");
  } finally {
    await client.close();
  }
}

main().catch((error) => {
  console.error('MongoDB setup failed:', error.message);
  process.exitCode = 1;
});
