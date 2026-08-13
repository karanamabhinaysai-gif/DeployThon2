import { PrismaClient } from "@prisma/client";

import { regenerateDeals } from "../src/lib/deals";
import type { Station } from "../src/lib/kitchen";

const prisma = new PrismaClient();

const hoursFromNow = (hours: number) => new Date(Date.now() + hours * 3_600_000);

const ingredients: { name: string; unit: string; quantity: number; expiresAt: Date | null }[] = [
  { name: "Tomatoes", unit: "kg", quantity: 4, expiresAt: hoursFromNow(5) },
  { name: "Paneer", unit: "kg", quantity: 3, expiresAt: hoursFromNow(20) },
  { name: "Chicken breast", unit: "kg", quantity: 6, expiresAt: hoursFromNow(40) },
  { name: "Lettuce", unit: "kg", quantity: 2, expiresAt: hoursFromNow(30) },
  { name: "Burger buns", unit: "pack", quantity: 10, expiresAt: hoursFromNow(60) },
  { name: "Potatoes", unit: "kg", quantity: 15, expiresAt: null },
  { name: "Cold brew concentrate", unit: "l", quantity: 5, expiresAt: hoursFromNow(70) },
];

const menu: {
  name: string;
  description: string;
  priceCents: number;
  station: Station;
  prepMinutes: number;
  uses: string[];
}[] = [
  {
    name: "Tomato Basil Pasta",
    description: "Fresh tomato sauce, basil, penne.",
    priceCents: 14000,
    station: "GRILL",
    prepMinutes: 9,
    uses: ["Tomatoes"],
  },
  {
    name: "Grilled Chicken Burger",
    description: "Grilled chicken breast, lettuce, toasted bun.",
    priceCents: 18000,
    station: "GRILL",
    prepMinutes: 11,
    uses: ["Chicken breast", "Lettuce", "Burger buns"],
  },
  {
    name: "Paneer Kathi Roll",
    description: "Spiced paneer wrapped with onions and mint chutney.",
    priceCents: 13000,
    station: "GRILL",
    prepMinutes: 8,
    uses: ["Paneer", "Tomatoes"],
  },
  {
    name: "Masala Fries",
    description: "Crisp fries tossed in chaat masala.",
    priceCents: 8000,
    station: "FRYER",
    prepMinutes: 6,
    uses: ["Potatoes"],
  },
  {
    name: "Garden Salad Bowl",
    description: "Lettuce, tomato, cucumber, lemon dressing.",
    priceCents: 11000,
    station: "COLD",
    prepMinutes: 4,
    uses: ["Lettuce", "Tomatoes"],
  },
  {
    name: "Cold Brew Coffee",
    description: "Slow-steeped cold brew over ice.",
    priceCents: 9000,
    station: "BEVERAGE",
    prepMinutes: 2,
    uses: ["Cold brew concentrate"],
  },
];

const timetable: {
  courseCode: string;
  title: string;
  dayOfWeek: number;
  startMinute: number;
  endMinute: number;
  location: string;
}[] = [];

for (let day = 1; day <= 5; day++) {
  timetable.push(
    { courseCode: "CS101", title: "Intro to Computing", dayOfWeek: day, startMinute: 9 * 60, endMinute: 9 * 60 + 50, location: "LT-1" },
    { courseCode: "MA201", title: "Linear Algebra", dayOfWeek: day, startMinute: 11 * 60, endMinute: 11 * 60 + 50, location: "LT-3" },
    { courseCode: "BIOL202", title: "Cell Biology Lab", dayOfWeek: day, startMinute: 14 * 60, endMinute: 15 * 60 + 30, location: "Lab-2" },
  );
}

async function main() {
  await prisma.orderItem.deleteMany();
  await prisma.order.deleteMany();
  await prisma.deal.deleteMany();
  await prisma.menuIngredient.deleteMany();
  await prisma.menuItem.deleteMany();
  await prisma.ingredient.deleteMany();
  await prisma.classSession.deleteMany();
  await prisma.student.deleteMany();

  const ingredientIds = new Map<string, string>();
  for (const ingredient of ingredients) {
    const created = await prisma.ingredient.create({ data: ingredient });
    ingredientIds.set(created.name, created.id);
  }

  for (const item of menu) {
    await prisma.menuItem.create({
      data: {
        name: item.name,
        description: item.description,
        priceCents: item.priceCents,
        station: item.station,
        prepMinutes: item.prepMinutes,
        ingredients: {
          create: item.uses.map((name) => ({ ingredientId: ingredientIds.get(name)! })),
        },
      },
    });
  }

  const student = await prisma.student.create({
    data: {
      name: "Srinath R",
      email: "srinath@campus.edu",
      classes: { create: timetable },
    },
  });

  await prisma.student.create({ data: { name: "Asha K", email: "asha@campus.edu" } });

  const deals = await regenerateDeals();
  console.log(
    `Seeded ${menu.length} menu items, a timetable for ${student.email}, and ${deals.length} rescue deals.`,
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
