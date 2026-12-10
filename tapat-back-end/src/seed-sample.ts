import 'dotenv/config';
import { randomUUID } from 'crypto';
import { Pool } from 'pg';
import { poolConfig } from './db/connection';
import { drizzle } from 'drizzle-orm/node-postgres';
import { eq, inArray } from 'drizzle-orm';
import { expenses, projects, safAllocations, users, type Deliverable } from './db/schema';

const d = (label: string, done: boolean, signoff = false): Deliverable => ({ id: randomUUID(), label, done, signoff });

async function main() {
  const pool = new Pool(poolConfig());
  const db = drizzle({ client: pool });

  const existing = await db.select({ id: projects.id }).from(projects).limit(1);
  if (existing.length) {
    console.log('Projects already exist. Nothing added.');
    await pool.end();
    return;
  }

  const [admin] = await db.select().from(users).where(eq(users.studentId, 'ADMIN-001')).limit(1);
  const [officer] = await db.select().from(users).where(eq(users.role, 'officer')).limit(1);
  if (!admin) throw new Error('ADMIN-001 not found. Run the seed first.');
  const creator = (officer ?? admin).id;

  await db
    .insert(safAllocations)
    .values({ schoolYear: '2026-2027', amount: '120000.00', updatedBy: admin.id })
    .onConflictDoNothing();

  const base = { createdBy: creator, reviewedBy: admin.id, reviewedAt: new Date() };
  const std = (done: number) => [
    d('Approved Project Proposal', done >= 1),
    d('Itemized Budget Breakdown', done >= 2),
    d('Official Receipts & Liquidation', done >= 3),
    d('Attendance & Photo Documentation', done >= 4),
    d('Dean Accomplishment Sign-off', done >= 5, true),
  ];

  const inserted = await db
    .insert(projects)
    .values([
      {
        ...base,
        title: 'CCS General Assembly & Freshmen Orientation',
        description: 'Departmental welcome assembly, student handbook orientation, and CCS-CSC financial briefing.',
        semester: '1st', schoolYear: '2026-2027', status: 'completed',
        proposedBudget: '28000.00', approvedBudget: '28000.00', deliverables: std(5),
      },
      {
        ...base,
        title: 'CCS Christmas Party & Tech Excellence Awards 2026',
        description: "Year-end celebration recognizing dean's listers, hackathon winners, and CCS student organizations.",
        semester: '1st', schoolYear: '2026-2027', status: 'ongoing',
        proposedBudget: '42000.00', approvedBudget: '42000.00', deliverables: std(4),
      },
      {
        createdBy: creator,
        title: 'CCS Week 2027: Innovation & DevCon',
        description: 'Five-day collegiate celebration featuring coding competitions, UI/UX sprints, and industry talks.',
        semester: '2nd', schoolYear: '2026-2027', status: 'under_review',
        proposedBudget: '35000.00',
        deliverables: [
          d('Approved Project Proposal', true),
          d('Itemized Budget Breakdown', true),
          d('Venue Reservation Letter', true),
          d('Sponsorship Letters', false),
          d('Attendance & Photo Documentation', false),
          d('Dean Accomplishment Sign-off', false, true),
        ],
      },
      {
        ...base,
        title: 'CCS Research Colloquium & Capstone Expo',
        description: 'Showcase of student research and capstone projects with industry panelists.',
        semester: '2nd', schoolYear: '2025-2026', status: 'completed',
        proposedBudget: '15000.00', approvedBudget: '15000.00', deliverables: std(5),
      },
    ])
    .returning({ id: projects.id, title: projects.title });

  const idOf = (start: string) => inserted.find((p) => p.title.startsWith(start))!.id;
  await db.insert(expenses).values([
    { projectId: idOf('CCS General'), description: 'Stage Backdrop & Sound System', amount: '11500.00', expenseDate: '2026-08-18', recordedBy: creator },
    { projectId: idOf('CCS General'), description: 'Freshmen Orientation Kits', amount: '14950.00', expenseDate: '2026-08-19', recordedBy: creator },
    { projectId: idOf('CCS Christmas'), description: 'Venue & Catering (OR #4790)', amount: '24000.00', expenseDate: '2026-11-20', recordedBy: creator },
    { projectId: idOf('CCS Christmas'), description: 'Plaques & Recognition Medals (OR #4791)', amount: '10000.00', expenseDate: '2026-12-01', recordedBy: creator },
    { projectId: idOf('CCS Research'), description: 'Printing, Posters & Certificates', amount: '10000.00', expenseDate: '2026-03-10', recordedBy: creator },
  ]);

  await pool.end();
  console.log('Sample projects added.');
}
main();


