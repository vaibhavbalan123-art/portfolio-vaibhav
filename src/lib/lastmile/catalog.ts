/**
 * Fictional master data for the last-mile simulation.
 * Hubs, delivery zones, grocery catalogue and name pools are entirely
 * invented — any resemblance to real brands, stores or persons is
 * coincidental and unintended.
 */

import type { DeliveryZone, Hub, Product } from "./types";

/* --------------------------------- Hubs --------------------------------- */

export const HUBS: Hub[] = [
  {
    id: "HUB-01",
    name: "Andheri North Hub",
    city: "Mumbai",
    zonesServed: ["ZN", "ZW"],
    capacityPerDay: 1700,
    processingFactor: 0.95,
    staffCount: 34,
    openedYear: 2021,
  },
  {
    id: "HUB-02",
    name: "Koramangala Hub",
    city: "Bengaluru",
    zonesServed: ["ZS", "ZE"],
    capacityPerDay: 1550,
    processingFactor: 1.02,
    staffCount: 30,
    openedYear: 2022,
  },
  {
    id: "HUB-03",
    name: "Powai West Hub",
    city: "Mumbai",
    zonesServed: ["ZW", "ZC"],
    capacityPerDay: 1300,
    processingFactor: 1.18,
    staffCount: 26,
    openedYear: 2020,
  },
  {
    id: "HUB-04",
    name: "Connaught Central Hub",
    city: "Delhi",
    zonesServed: ["ZN", "ZC"],
    capacityPerDay: 1600,
    processingFactor: 1.06,
    staffCount: 31,
    openedYear: 2021,
  },
  {
    id: "HUB-05",
    name: "Saltlake East Hub",
    city: "Kolkata",
    zonesServed: ["ZE", "ZN"],
    capacityPerDay: 1150,
    processingFactor: 1.24,
    staffCount: 22,
    openedYear: 2019,
  },
  {
    id: "HUB-06",
    name: "Gachibowli Hub",
    city: "Hyderabad",
    zonesServed: ["ZS", "ZC"],
    capacityPerDay: 1400,
    processingFactor: 0.98,
    staffCount: 27,
    openedYear: 2022,
  },
  {
    id: "HUB-07",
    name: "Teynampet Hub",
    city: "Chennai",
    zonesServed: ["ZS", "ZW"],
    capacityPerDay: 1250,
    processingFactor: 1.09,
    staffCount: 24,
    openedYear: 2023,
  },
  {
    id: "HUB-08",
    name: "Baner West Hub",
    city: "Pune",
    zonesServed: ["ZW", "ZN"],
    capacityPerDay: 1100,
    processingFactor: 0.93,
    staffCount: 21,
    openedYear: 2023,
  },
];

/* ----------------------------- Delivery zones ---------------------------- */

export const ZONES: DeliveryZone[] = [
  {
    id: "ZN",
    name: "North Zone",
    baseDeliveryMinutes: 22,
    avgDistanceKm: 4.2,
    slaMinutes: 82,
    areas: ["Model Town", "Civil Lines", "Rohini Sector 9", "Lake View Nagar", "Hillcrest Enclave"],
  },
  {
    id: "ZS",
    name: "South Zone",
    baseDeliveryMinutes: 26,
    avgDistanceKm: 5.1,
    slaMinutes: 90,
    areas: ["Palm Meadows", "Green Park Ext.", "Sunrise Colony", "Marina Residency", "Orchid Layout"],
  },
  {
    id: "ZE",
    name: "East Zone",
    baseDeliveryMinutes: 31,
    avgDistanceKm: 6.4,
    slaMinutes: 100,
    areas: ["Saltlake Sector 3", "Riverside Greens", "Manikpur Heights", "Emerald Township", "Lakeshore Avenue"],
  },
  {
    id: "ZW",
    name: "West Zone",
    baseDeliveryMinutes: 24,
    avgDistanceKm: 4.7,
    slaMinutes: 85,
    areas: ["Rosewood Society", "Bandra Reclaim", "Sunset Boulevard", "Palm Grove", "Maple County"],
  },
  {
    id: "ZC",
    name: "Central Zone",
    baseDeliveryMinutes: 18,
    avgDistanceKm: 3.1,
    slaMinutes: 76,
    areas: ["Minto Park", "Plaza District", "Old Quarter", "Metro Central", "Regal Square"],
  },
];

/* -------------------------- Grocery product list ------------------------- */

const P = (sku: string, name: string, category: string, unit: string, price: number): Product => ({
  sku,
  name,
  category,
  unit,
  price,
});

export const PRODUCTS: Product[] = [
  // Fruits & Vegetables
  P("SKU-1001", "Farm Fresh Bananas", "Fruits & Vegetables", "500 g", 42),
  P("SKU-1002", "Alphonso Mangoes", "Fruits & Vegetables", "1 kg", 289),
  P("SKU-1003", "Kashmiri Apples", "Fruits & Vegetables", "1 kg", 210),
  P("SKU-1004", "Nagpur Oranges", "Fruits & Vegetables", "1 kg", 125),
  P("SKU-1005", "Tomatoes Premium", "Fruits & Vegetables", "1 kg", 38),
  P("SKU-1006", "Onions Red", "Fruits & Vegetables", "1 kg", 34),
  P("SKU-1007", "Potatoes New Crop", "Fruits & Vegetables", "1 kg", 30),
  P("SKU-1008", "Baby Spinach", "Fruits & Vegetables", "250 g", 45),
  P("SKU-1009", "Bell Pepper Trio Pack", "Fruits & Vegetables", "450 g", 119),
  P("SKU-1010", "Cucumbers English", "Fruits & Vegetables", "500 g", 48),
  P("SKU-1011", "Avocado Hass", "Fruits & Vegetables", "2 pcs", 199),
  P("SKU-1012", "Grapes Seedless Black", "Fruits & Vegetables", "500 g", 89),
  P("SKU-1013", "Pomegranate Whole", "Fruits & Vegetables", "500 g", 112),
  P("SKU-1014", "Lady Finger Bhindi", "Fruits & Vegetables", "500 g", 36),
  P("SKU-1015", "Green Chillies", "Fruits & Vegetables", "100 g", 15),
  P("SKU-1016", "Coriander Bunch", "Fruits & Vegetables", "100 g", 12),
  P("SKU-1017", "Lemons Juicy", "Fruits & Vegetables", "500 g", 28),
  P("SKU-1018", "Strawberry Punnet", "Fruits & Vegetables", "200 g", 165),
  // Dairy & Eggs
  P("SKU-2001", "Toned Milk Pouch", "Dairy & Eggs", "500 ml", 27),
  P("SKU-2002", "Full Cream Milk", "Dairy & Eggs", "1 L", 66),
  P("SKU-2003", "Farm Eggs White", "Dairy & Eggs", "10 pcs", 85),
  P("SKU-2004", "Brown Eggs Free Range", "Dairy & Eggs", "6 pcs", 92),
  P("SKU-2005", "Amul Butter", "Dairy & Eggs", "500 g", 275),
  P("SKU-2006", "Greek Yoghurt", "Dairy & Eggs", "400 g", 145),
  P("SKU-2007", "Paneer Fresh", "Dairy & Eggs", "200 g", 95),
  P("SKU-2008", "Cheddar Cheese Block", "Dairy & Eggs", "200 g", 235),
  P("SKU-2009", "Mozzarella Shreds", "Dairy & Eggs", "200 g", 189),
  P("SKU-2010", "Fresh Cream", "Dairy & Eggs", "250 ml", 78),
  P("SKU-2011", "Malai Paneer Diced", "Dairy & Eggs", "250 g", 118),
  P("SKU-2012", "Lassi Sweet Punjabi", "Dairy & Eggs", "200 ml", 35),
  // Bakery
  P("SKU-3001", "Whole Wheat Bread", "Bakery", "400 g", 55),
  P("SKU-3002", "Multigrain Loaf", "Bakery", "450 g", 68),
  P("SKU-3003", "Butter Croissant", "Bakery", "2 pcs", 89),
  P("SKU-3004", "Chocolate Muffins", "Bakery", "4 pcs", 149),
  P("SKU-3005", "Bagels Plain", "Bakery", "4 pcs", 125),
  P("SKU-3006", "Pav Buns", "Bakery", "6 pcs", 40),
  P("SKU-3007", "Garlic Breadsticks", "Bakery", "200 g", 99),
  P("SKU-3008", "Donuts Assorted", "Bakery", "6 pcs", 199),
  P("SKU-3009", "Brownie Fudge", "Bakery", "250 g", 175),
  P("SKU-3010", "Atta Cookies Oats", "Bakery", "300 g", 115),
  // Beverages
  P("SKU-4001", "Orange Juice No Sugar", "Beverages", "1 L", 148),
  P("SKU-4002", "Cold Pressed Guava", "Beverages", "500 ml", 132),
  P("SKU-4003", "Filter Coffee Powder", "Beverages", "500 g", 285),
  P("SKU-4004", "Green Tea Bags", "Beverages", "25 bags", 199),
  P("SKU-4005", "Masala Chai Premix", "Beverages", "250 g", 165),
  P("SKU-4006", "Sparkling Water Lemon", "Beverages", "750 ml", 95),
  P("SKU-4007", "Cola Zero", "Beverages", "750 ml", 65),
  P("SKU-4008", "Coconut Water Tender", "Beverages", "200 ml x 3", 120),
  P("SKU-4009", "Protein Shake Vanilla", "Beverages", "400 ml", 265),
  P("SKU-4010", "Almond Milk Unsweetened", "Beverages", "1 L", 315),
  P("SKU-4011", "Iced Coffee Latte", "Beverages", "250 ml", 88),
  P("SKU-4012", "Lemon Iced Tea", "Beverages", "1 L", 108),
  // Snacks
  P("SKU-5001", "Potato Chips Classic", "Snacks", "150 g", 65),
  P("SKU-5002", "Roasted Makhana", "Snacks", "100 g", 98),
  P("SKU-5003", "Nachos Cheese", "Snacks", "150 g", 132),
  P("SKU-5004", "Mixed Nuts Premium", "Snacks", "250 g", 389),
  P("SKU-5005", "Protein Bars Choco", "Snacks", "6 x 60 g", 345),
  P("SKU-5006", "Biscuits Butter Home", "Snacks", "400 g", 72),
  P("SKU-5007", "Dark Chocolate 70%", "Snacks", "100 g", 158),
  P("SKU-5008", "Popcorn Butter Microwavable", "Snacks", "3 x 100 g", 132),
  P("SKU-5009", "Mathri Rajasthani", "Snacks", "250 g", 85),
  P("SKU-5010", "Banana Chips Kerala", "Snacks", "200 g", 78),
  // Staples
  P("SKU-6001", "Basmati Rice Premium", "Staples", "1 kg", 165),
  P("SKU-6002", "Whole Wheat Atta", "Staples", "5 kg", 245),
  P("SKU-6003", "Toor Dal Arhar", "Staples", "1 kg", 178),
  P("SKU-6004", "Chana Dal", "Staples", "1 kg", 122),
  P("SKU-6005", "Sunflower Oil", "Staples", "1 L", 152),
  P("SKU-6006", "Olive Oil Extra Virgin", "Staples", "500 ml", 485),
  P("SKU-6007", "Iodised Salt", "Staples", "1 kg", 28),
  P("SKU-6008", "Sugar Refined", "Staples", "1 kg", 52),
  P("SKU-6009", "Turmeric Powder", "Staples", "200 g", 62),
  P("SKU-6010", "Red Chilli Powder", "Staples", "200 g", 68),
  P("SKU-6011", "Garam Masala Blend", "Staples", "100 g", 95),
  P("SKU-6012", "Basmati Brown Rice", "Staples", "1 kg", 195),
  P("SKU-6013", "Quinoa White", "Staples", "500 g", 285),
  P("SKU-6014", "Sooji Rava", "Staples", "500 g", 42),
  P("SKU-6015", "Besan Gram Flour", "Staples", "500 g", 58),
  // Household
  P("SKU-7001", "Dishwash Liquid Lemon", "Household", "750 ml", 165),
  P("SKU-7002", "Detergent Powder", "Household", "1 kg", 138),
  P("SKU-7003", "Floor Cleaner Citrus", "Household", "1 L", 185),
  P("SKU-7004", "Garbage Bags Medium", "Household", "30 pcs", 95),
  P("SKU-7005", "Tissue Paper Rolls", "Household", "4 rolls", 165),
  P("SKU-7006", "Mosquito Repellent Refill", "Household", "2 pcs", 118),
  P("SKU-7007", "Scrub Sponge Pack", "Household", "3 pcs", 65),
  P("SKU-7008", "Room Freshener Lavender", "Household", "220 ml", 142),
  P("SKU-7009", "Phenyl Surface Cleaner", "Household", "500 ml", 88),
  P("SKU-7010", "Hangers Set of 6", "Household", "6 pcs", 175),
  // Personal Care
  P("SKU-8001", "Face Wash Neem", "Personal Care", "150 ml", 165),
  P("SKU-8002", "Shampoo Anti-Dandruff", "Personal Care", "340 ml", 285),
  P("SKU-8003", "Toothpaste Herbal", "Personal Care", "150 g", 95),
  P("SKU-8004", "Handwash Refill", "Personal Care", "750 ml", 138),
  P("SKU-8005", "Body Lotion Aloe", "Personal Care", "400 ml", 225),
  P("SKU-8006", "Sanitary Pads XL", "Personal Care", "30 pcs", 345),
  P("SKU-8007", "Deodorant Roll-On", "Personal Care", "50 ml", 148),
  P("SKU-8008", "Sunscreen SPF 50", "Personal Care", "80 g", 399),
  P("SKU-8009", "Moisturising Soap Pack", "Personal Care", "4 x 100 g", 156),
  // Frozen
  P("SKU-9001", "Frozen Green Peas", "Frozen", "500 g", 95),
  P("SKU-9002", "Frozen Sweet Corn", "Frozen", "500 g", 88),
  P("SKU-9003", "Veg Momos Steamed", "Frozen", "400 g", 165),
  P("SKU-9004", "Paneer Tikka Nuggets", "Frozen", "320 g", 215),
  P("SKU-9005", "French Fries Crinkle", "Frozen", "750 g", 185),
  P("SKU-9006", "Vanilla Ice Cream Tub", "Frozen", "700 ml", 265),
  P("SKU-9007", "Mango Kulfi Sticks", "Frozen", "4 pcs", 145),
  P("SKU-9008", "Frozen Blueberries", "Frozen", "300 g", 345),
  P("SKU-9009", "Paratha Plain Frozen", "Frozen", "5 pcs", 125),
  P("SKU-9010", "Malai Barfi Box", "Frozen", "250 g", 195),
  // Baby Care
  P("SKU-9501", "Baby Diapers M", "Baby Care", "36 pcs", 545),
  P("SKU-9502", "Baby Wipes Aloe", "Baby Care", "72 pcs", 199),
  P("SKU-9503", "Baby Cereal Wheat", "Baby Care", "300 g", 235),
  P("SKU-9504", "Baby Lotion Gentle", "Baby Care", "200 ml", 265),
  P("SKU-9505", "Baby Shampoo No Tears", "Baby Care", "200 ml", 189),
  P("SKU-9506", "Baby Food Apple Puree", "Baby Care", "2 x 100 g", 158),
];

export const PRODUCT_CATEGORIES = Array.from(
  new Set(PRODUCTS.map((p) => p.category))
);

/* ------------------------------ Name pools ------------------------------- */

export const FIRST_NAMES = [
  "Aarav", "Vivaan", "Aditya", "Ishaan", "Kabir", "Reyansh", "Arjun", "Rohan",
  "Sarthak", "Devansh", "Ananya", "Diya", "Aadhya", "Myra", "Saanvi", "Ira",
  "Kiara", "Anika", "Riya", "Navya", "Pooja", "Shreya", "Kavya", "Meera",
  "Tara", "Nisha", "Farhan", "Imran", "Zoya", "Sana", "Ayesha", "Rahul",
  "Vikram", "Nikhil", "Suresh", "Harsh", "Varun", "Prateek", "Siddharth",
  "Abhishek", "Neha", "Priya", "Swati", "Divya", "Preeti", "Shalini",
  "Anjali", "Ritika", "Sneha", "Lavanya", "Gaurav", "Manish", "Yash",
  "Rakesh", "Deepak", "Ajay", "Sunil", "Rohit", "Sameer", "Karan",
];

export const LAST_NAMES = [
  "Sharma", "Verma", "Gupta", "Mehta", "Patel", "Joshi", "Iyer", "Nair",
  "Reddy", "Rao", "Das", "Bose", "Chatterjee", "Banerjee", "Ghosh", "Singh",
  "Kaur", "Malhotra", "Kapoor", "Bhat", "Pillai", "Menon", "Shetty", "Naik",
  "Desai", "Kulkarni", "Joshi", "Trivedi", "Pandey", "Mishra", "Tiwari",
  "Agarwal", "Bansal", "Goel", "Khanna", "Sethi", "Chopra", "Bhatt",
];

export const RIDER_NAMES = [
  "Suresh Kadam", "Ramesh Yadav", "Imran Shaikh", "Deepak Sawant", "Arjun Nair",
  "Pravin Jadhav", "Sameer Khan", "Ganesh Pawar", "Vikas Kamble", "Ravi Shetty",
  "Santosh More", "Ajay Thakur", "Mohan Rao", "Kiran Patil", "Amit Verma",
  "Sunil Das", "Rahul Barua", "Nitin Chavan", "Farooq Ansari", "Manoj Singh",
  "Dinesh Pal", "Rakesh Kumar", "Pankaj Raut", "Sanjay Solanki", "Bharat Rathod",
  "Naveen Gowda", "Prakash Reddy", "Mahesh Naik", "Lokesh Gowda", "Harish Prasad",
  "Arun Mishra", "Kishor Sahu", "Bala Murugan", "Vignesh Kumar", "Anbu Selvan",
  "Rajendran Iyer", "Sathish Kumar", "Muthu Karthik", "Vijay Anand", "Gopal Krishnan",
  "Tarun Sethi", "Rohit Bhatt", "Jeetu Ram", "Anil Rawat", "Devendra Yadav",
  "Shyam Bihari", "Ranjan Tiwari", "Neeraj Dubey", "Ashok Bind", "Chandan Jha",
];

export const CANCELLATION_REASONS = [
  "Customer unavailable",
  "Out of stock at hub",
  "Address not serviceable",
  "Payment verification failed",
  "Duplicate order placed",
  "Customer requested change",
  "Hub capacity overflow",
  "Weather disruption",
];

export const FAILURE_REASONS = [
  "Customer not at home",
  "Address unreachable",
  "Gate access denied",
  "Customer refused acceptance",
  "Wrong contact number",
];

export const AREAS_NOISE = ["Near", "Opposite", "Behind", "Adjacent to", "Block"];
