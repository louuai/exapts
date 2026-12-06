/**
 * OMEGA — Seed script.
 * Ports the v1 in-memory dataset into Postgres so the demo opens with
 * realistic content.
 *
 * SAFETY RULES (production readiness):
 *  - Never runs automatically (not in Dockerfile, boot or start scripts).
 *  - Refuses to run with NODE_ENV=production unless ALLOW_PROD_SEED=true.
 *  - CREATE-ONLY: every write is an upsert with `update: {}` — re-running the
 *    seed never overwrites existing rows (passwords, roles, admin edits).
 *  - In production it seeds CONTENT ONLY: no admin account, no demo login,
 *    no sample leads. Demo post authors get an unusable random password.
 *    Create the real admin with POST /api/admin/register after the first seed.
 */
import 'dotenv/config'; // local: read backend/.env (never overrides real env vars)
import crypto from 'crypto';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const IS_PROD = process.env.NODE_ENV === 'production';
if (IS_PROD && process.env.ALLOW_PROD_SEED !== 'true') {
  console.error('  ✖ Refusing to seed with NODE_ENV=production. Set ALLOW_PROD_SEED=true to seed content only.');
  process.exit(1);
}

const prisma = new PrismaClient();

async function main() {
  console.log(`  Seeding OMEGA Postgres (${IS_PROD ? 'production: content only' : 'development: content + demo accounts'})…`);

  /* ---------------------------------------------------------------- USERS */
  // Dev: well-known demo passwords. Prod: random secrets nobody knows (login impossible).
  const unusable = () => bcrypt.hashSync(crypto.randomBytes(32).toString('hex'), 10);
  const passDemo  = IS_PROD ? unusable() : bcrypt.hashSync('demo1234', 10);
  const passAdmin = IS_PROD ? unusable() : bcrypt.hashSync('admin1234', 10);

  const userSeeds = [
    {
      id: 'u-admin', email: 'admin@omega.mu', name: 'OMEGA Admin',
      phone: '+230 5 720 14 22', role: 'admin',
      avatar: 'https://api.dicebear.com/7.x/initials/svg?seed=OMEGA%20Admin',
      bio: 'Compte administrateur OMEGA.', location: 'Port-Louis',
      passwordHash: passAdmin,
    },
    {
      id: 'u-demo', email: 'demo@omega.mu', name: 'Démo Utilisateur',
      phone: '+33 6 12 34 56 78', role: 'user',
      avatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=256&q=80',
      bio: 'Expatrié français installé à Grand Baie depuis 2 ans.',
      location: 'Grand Baie', passwordHash: passDemo,
    },
    // Seeded post authors — full accounts so they can be followed, messaged, etc.
    { id: 'u-claire', email: 'claire@omega.mu',  name: 'Claire Vidal',  passwordHash: passDemo,
      avatar: 'https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=128&q=80', location: 'Tamarin' },
    { id: 'u-marc',   email: 'marc@omega.mu',    name: 'Marc Dupont',   passwordHash: passDemo,
      avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=128&q=80', location: 'Grand Baie' },
    { id: 'u-sophie', email: 'sophie@omega.mu',  name: 'Sophie Martin', passwordHash: passDemo,
      avatar: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=128&q=80', location: 'Flic-en-Flac' },
    { id: 'u-leo',    email: 'leo@omega.mu',     name: 'Léo Bernard',   passwordHash: passDemo,
      avatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=128&q=80', location: 'Moka' },
    { id: 'u-amelie', email: 'amelie@omega.mu',  name: 'Amélie Roche',  passwordHash: passDemo,
      avatar: 'https://images.unsplash.com/photo-1487412720507-e7ab37603c6f?w=128&q=80', location: 'Pereybère' },
  ];
  // Production: no admin and no demo login account.
  const usersToSeed = IS_PROD ? userSeeds.filter((u) => !['u-admin', 'u-demo'].includes(u.id)) : userSeeds;
  for (const u of usersToSeed) {
    await prisma.user.upsert({ where: { id: u.id }, update: {}, create: u });
  }
  console.log(`    users: ${usersToSeed.length}`);

  /* ----------------------------------------------------------- PROPERTIES */
  const agentElodie = { name: 'Élodie Maréchal', agency: 'OMEGA Premium Real Estate', phone: '+230 5 720 14 22', avatar: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=256&q=80' };
  const agentKarim  = { name: 'Karim Hassen',    agency: 'OMEGA Premium Real Estate', phone: '+230 5 462 88 91', avatar: 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=256&q=80' };
  const agentLaure  = { name: 'Laure Pinto',     agency: 'OMEGA Premium Real Estate', phone: '+230 5 911 04 73', avatar: 'https://images.unsplash.com/photo-1580489944761-15a19d654956?w=256&q=80' };

  const properties = [
    { id: 'ma7-1735', reference: 'MA7-1735', title: 'Villa contemporaine 5 pièces — vue mer', titleEn: 'Contemporary 5-room villa — sea view', type: 'Villa', transaction: 'sale', price: 1690000, location: 'Grand Baie', region: 'Nord', surface: 416, landSurface: 720, rooms: 5, bedrooms: 4, bathrooms: 4, parking: 2, yearBuilt: 2023, eligibility: 'PDS — éligible Residence Permit', images: ['https://images.unsplash.com/photo-1613490493576-7fde63acd811?w=1600&q=80','https://images.unsplash.com/photo-1600585154526-990dced4db0d?w=1600&q=80','https://images.unsplash.com/photo-1600585154340-be6161a56a0c?w=1600&q=80','https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?w=1600&q=80'], description: 'Magnifique villa de 416 m² au cœur de Grand Baie, dans un domaine sécurisé. Architecture contemporaine en U autour d\'une piscine privative, 4 suites avec dressing, immense terrasse vue mer et jardin tropical entretenu.', features: ['Piscine privée 10x4 m','Vue mer partielle','4 suites avec dressing','Pool house & SPA','Domotique intégrée','Climatisation gainable','Jardin paysager 720 m²','Garage double','Domaine sécurisé 24/7'], tags: ['Expat Opportunity','PDS éligible'], agent: agentElodie, featured: true, new: true, sourceUrl: 'https://www.decordier-immobilier.mu/fr/achat/ref-ma7-1735/', listedAt: new Date('2026-04-22') },
    { id: 'ma7-1805', reference: 'MA7-1805', title: 'Maison familiale 4 pièces — quartier résidentiel', titleEn: '4-room family home', type: 'Maison', transaction: 'sale', price: 595000, location: 'Grand Baie', region: 'Nord', surface: 232, landSurface: 480, rooms: 4, bedrooms: 3, bathrooms: 2, parking: 2, yearBuilt: 2021, eligibility: 'PDS — éligible Residence Permit', images: ['https://images.unsplash.com/photo-1564013799919-ab600027ffc6?w=1600&q=80','https://images.unsplash.com/photo-1600566753190-17f0baa2a6c3?w=1600&q=80'], description: 'Charmante maison familiale plain-pied 232 m², piscine, terrasse couverte, jardin paysager.', features: ['Piscine 7x3 m','Terrasse couverte 35 m²','Jardin paysager 480 m²','3 chambres climatisées','Carport 2 voitures'], tags: ['Expat Opportunity'], agent: agentLaure, featured: false, new: true, sourceUrl: 'https://www.decordier-immobilier.mu/fr/achat/ref-ma7-1805/', listedAt: new Date('2026-04-28') },
    { id: 'ma7-1815', reference: 'MA7-1815', title: 'Villa golf 6 pièces — Beau Champ', titleEn: '6-room golf villa — Beau Champ', type: 'Villa', transaction: 'sale', price: 2350000, location: 'Beau Champ', region: 'Est', surface: 445, landSurface: 1250, rooms: 6, bedrooms: 5, bathrooms: 5, parking: 3, yearBuilt: 2022, eligibility: 'IRS — éligible Residence Permit', images: ['https://images.unsplash.com/photo-1613977257363-707ba9348227?w=1600&q=80','https://images.unsplash.com/photo-1613490493576-7fde63acd811?w=1600&q=80','https://images.unsplash.com/photo-1600607687126-c2c34efe0a8d?w=1600&q=80'], description: 'Villa d\'exception 445 m² au sein d\'un domaine golfique 5 étoiles.', features: ['Vue golf 18 trous','Piscine miroir 12x5 m','Accès plage privée','5 suites','Cave à vin'], tags: ['Expat Opportunity','Investissement'], agent: agentElodie, featured: true, new: true, sourceUrl: 'https://www.decordier-immobilier.mu/fr/achat/ref-ma7-1815/', listedAt: new Date('2026-04-15') },
    { id: 'ma7-1870', reference: 'MA7-1870', title: 'Appartement 4 pièces — résidence haut standing', titleEn: '4-room apartment — luxury residence', type: 'Appartement', transaction: 'sale', price: 845000, location: 'Grand Baie', region: 'Nord', surface: 215, rooms: 4, bedrooms: 3, bathrooms: 3, parking: 2, yearBuilt: 2024, eligibility: 'PDS — éligible Residence Permit', images: ['https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?w=1600&q=80','https://images.unsplash.com/photo-1600121848594-d8644e57abab?w=1600&q=80'], description: 'Appartement neuf 215 m² avec terrasse 50 m² vue mer, piscine, salle de sport et conciergerie.', features: ['Terrasse 50 m² vue mer','Suite parentale avec dressing','Piscine commune & SPA','Salle de sport','Conciergerie 7j/7'], tags: ['Expat Opportunity','Neuf'], agent: agentKarim, featured: true, new: true, sourceUrl: 'https://www.decordier-immobilier.mu/fr/achat/ref-ma7-1870/', listedAt: new Date('2026-05-02') },
    { id: 'ma7-1694', reference: 'MA7-1694', title: 'Villa 5 pièces — domaine sécurisé', titleEn: '5-room villa — gated estate', type: 'Villa', transaction: 'sale', price: 1820000, location: 'Grand Baie', region: 'Nord', surface: 435, landSurface: 980, rooms: 5, bedrooms: 4, bathrooms: 4, parking: 2, yearBuilt: 2022, eligibility: 'PDS — éligible Residence Permit', images: ['https://images.unsplash.com/photo-1600585154340-be6161a56a0c?w=1600&q=80','https://images.unsplash.com/photo-1600566753190-17f0baa2a6c3?w=1600&q=80'], description: 'Villa 435 m² au sein d\'un domaine sécurisé du Nord, 4 chambres, piscine.', features: ['Piscine privée 9x4 m','Suite parentale avec terrasse','Cuisine américaine équipée','Bureau','Domaine sécurisé 24/7'], tags: [], agent: agentKarim, featured: true, new: false, sourceUrl: 'https://www.decordier-immobilier.mu/fr/achat/ref-ma7-1694/', listedAt: new Date('2026-04-10') },
    { id: 'ma7-1564', reference: 'MA7-1564', title: 'Villa 5 pièces — Balaclava', titleEn: '5-room villa — Balaclava', type: 'Villa', transaction: 'sale', price: 1295000, location: 'Balaclava', region: 'Nord', surface: 300, landSurface: 650, rooms: 5, bedrooms: 4, bathrooms: 3, parking: 2, yearBuilt: 2021, eligibility: 'Smart City — éligible Residence Permit', images: ['https://images.unsplash.com/photo-1600585154526-990dced4db0d?w=1600&q=80','https://images.unsplash.com/photo-1564013799919-ab600027ffc6?w=1600&q=80'], description: 'Belle villa familiale 300 m² au sein d\'un Smart City à Balaclava.', features: ['Piscine privée 8x3,5 m','4 chambres climatisées','Double séjour','Smart City sécurisée'], tags: ['Smart City'], agent: agentLaure, featured: false, new: false, sourceUrl: 'https://www.decordier-immobilier.mu/fr/achat/ref-ma7-1564/', listedAt: new Date('2026-03-30') },
    { id: 'ma7-1532', reference: 'MA7-1532', title: 'Appartement 4 pièces — Pointe aux Canonniers', titleEn: '4-room apartment — Pointe aux Canonniers', type: 'Appartement', transaction: 'sale', price: 549000, location: 'Pointe aux Canonniers', region: 'Nord', surface: 142, rooms: 4, bedrooms: 3, bathrooms: 2, parking: 1, yearBuilt: 2020, eligibility: 'PDS — éligible Residence Permit', images: ['https://images.unsplash.com/photo-1493809842364-78817add7ffb?w=1600&q=80','https://images.unsplash.com/photo-1600121848594-d8644e57abab?w=1600&q=80'], description: 'Appartement 142 m² à 200 m de la plage de Pointe aux Canonniers.', features: ['Pieds dans l\'eau','Vue lagon','Terrasse 22 m²','Piscine commune'], tags: [], agent: agentKarim, featured: false, new: false, sourceUrl: 'https://www.decordier-immobilier.mu/fr/achat/ref-ma7-1532/', listedAt: new Date('2026-04-05') },
    { id: 'ma7-1490', reference: 'MA7-1490', title: 'Appartement 4 pièces — Pereybère', titleEn: '4-room apartment — Pereybère', type: 'Appartement', transaction: 'sale', price: 685000, location: 'Pereybère', region: 'Nord', surface: 189, rooms: 4, bedrooms: 3, bathrooms: 2, parking: 1, yearBuilt: 2022, eligibility: 'PDS — éligible Residence Permit', images: ['https://images.unsplash.com/photo-1560448204-e02f11c3d0e2?w=1600&q=80','https://images.unsplash.com/photo-1600121848594-d8644e57abab?w=1600&q=80'], description: 'Appartement 189 m² au dernier étage d\'une résidence intimiste à Pereybère.', features: ['Dernier étage','Vue baie panoramique','Grande terrasse','Quartier expat'], tags: [], agent: agentLaure, featured: false, new: false, sourceUrl: 'https://www.decordier-immobilier.mu/fr/achat/ref-ma7-1490/', listedAt: new Date('2026-03-18') },
    { id: 'ma7-1459', reference: 'MA7-1459', title: "Appartement d'exception 8 pièces — 747 m²", titleEn: 'Exceptional 8-room apartment — 747 sqm', type: 'Appartement', transaction: 'sale', price: 4150000, location: 'Grand Baie', region: 'Nord', surface: 747, rooms: 8, bedrooms: 6, bathrooms: 6, parking: 4, yearBuilt: 2024, eligibility: 'PDS / IRS — éligible Residence Permit', images: ['https://images.unsplash.com/photo-1613553423824-58a4a08fcb98?w=1600&q=80','https://images.unsplash.com/photo-1613490493576-7fde63acd811?w=1600&q=80','https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?w=1600&q=80'], description: 'Appartement trophée 747 m² sur 2 niveaux, 6 suites, terrasses 180 m² avec piscine et jacuzzi.', features: ['2 niveaux','6 suites avec dressing','Terrasses 180 m² avec piscine','Salle de cinéma','Conciergerie 5 étoiles'], tags: ['Trophée','Expat Opportunity'], agent: agentElodie, featured: true, new: true, sourceUrl: 'https://www.decordier-immobilier.mu/fr/achat/ref-ma7-1459/', listedAt: new Date('2026-05-04') },
    { id: 'ma7-1448', reference: 'MA7-1448', title: 'Maison 7 pièces — domaine résidentiel', titleEn: '7-room house', type: 'Maison', transaction: 'sale', price: 1980000, location: 'Grand Baie', region: 'Nord', surface: 400, landSurface: 1100, rooms: 7, bedrooms: 5, bathrooms: 4, parking: 3, yearBuilt: 2020, eligibility: 'PDS — éligible Residence Permit', images: ['https://images.unsplash.com/photo-1600585154526-990dced4db0d?w=1600&q=80','https://images.unsplash.com/photo-1600566753190-17f0baa2a6c3?w=1600&q=80'], description: 'Vaste maison familiale 400 m² sur 1 100 m² de terrain.', features: ['7 pièces','Terrain 1 100 m²','Piscine 11x5 m','Pool house'], tags: [], agent: agentKarim, featured: false, new: false, sourceUrl: 'https://www.decordier-immobilier.mu/fr/achat/ref-ma7-1448/', listedAt: new Date('2026-03-12') },
    { id: 'ma7-1911', reference: 'MA7-1911', title: 'Villa neuve 5 pièces — 420 m²', titleEn: 'Brand-new 5-room villa — 420 sqm', type: 'Villa', transaction: 'sale', price: 1745000, location: 'Grand Baie', region: 'Nord', surface: 420, landSurface: 850, rooms: 5, bedrooms: 4, bathrooms: 4, parking: 2, yearBuilt: 2025, eligibility: 'PDS — éligible Residence Permit', images: ['https://images.unsplash.com/photo-1600585154340-be6161a56a0c?w=1600&q=80','https://images.unsplash.com/photo-1613490493576-7fde63acd811?w=1600&q=80'], description: 'Villa neuve 420 m² livrée 2025, signée par un architecte mauricien reconnu.', features: ['Livrée 2025','Architecte renommé','Piscine miroir','Garantie décennale'], tags: ['Neuf'], agent: agentElodie, featured: true, new: true, sourceUrl: 'https://www.decordier-immobilier.mu/fr/achat/ref-ma7-1911/', listedAt: new Date('2026-05-08') },
    { id: 'ma7-1882', reference: 'MA7-1882', title: 'Penthouse 4 pièces — 400 m² vue mer', titleEn: '4-room penthouse — 400 sqm sea view', type: 'Penthouse', transaction: 'sale', price: 2890000, location: 'Grand Baie', region: 'Nord', surface: 400, rooms: 4, bedrooms: 3, bathrooms: 3, parking: 3, yearBuilt: 2024, eligibility: 'PDS / IRS — éligible Residence Permit', images: ['https://images.unsplash.com/photo-1613490493576-7fde63acd811?w=1600&q=80','https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?w=1600&q=80','https://images.unsplash.com/photo-1613553423824-58a4a08fcb98?w=1600&q=80'], description: 'Penthouse 4 pièces de 400 m² au dernier étage d\'une résidence iconique. Vue mer 270°.', features: ['Dernier étage','Vue mer 270°','Terrasse 120 m² avec piscine privée','Jacuzzi'], tags: ['Trophée','Expat Opportunity'], agent: agentElodie, featured: true, new: true, sourceUrl: 'https://www.decordier-immobilier.mu/fr/achat/ref-ma7-1882/', listedAt: new Date('2026-05-10') },
    { id: 'ma7-1340', reference: 'MA7-1340', title: 'Villa 5 pièces — Rivière Noire', titleEn: '5-room villa — Rivière Noire', type: 'Villa', transaction: 'sale', price: 2650000, location: 'Rivière Noire', region: 'Ouest', surface: 507, landSurface: 1400, rooms: 5, bedrooms: 4, bathrooms: 4, parking: 3, yearBuilt: 2021, eligibility: 'IRS — éligible Residence Permit', images: ['https://images.unsplash.com/photo-1613977257363-707ba9348227?w=1600&q=80','https://images.unsplash.com/photo-1600585154340-be6161a56a0c?w=1600&q=80'], description: 'Villa 507 m² au sein d\'un domaine équestre et golf de Rivière Noire.', features: ['Vue Morne Brabant','Domaine équestre & golf','4 suites','Piscine 12x5 m'], tags: [], agent: agentKarim, featured: true, new: false, sourceUrl: 'https://www.decordier-immobilier.mu/fr/achat/ref-ma7-1340/', listedAt: new Date('2026-02-22') },
    // Locations
    { id: 'rent-gb',  reference: 'LOC-GB-001',  title: 'Villa 4 pièces meublée — location longue durée', titleEn: '4-room furnished villa — long-term rental', type: 'Villa', transaction: 'rent', price: 3800, location: 'Grand Baie', region: 'Nord', surface: 260, landSurface: 580, rooms: 4, bedrooms: 3, bathrooms: 3, parking: 2, yearBuilt: 2022, eligibility: 'Location — non éligible Residence Permit', images: ['https://images.unsplash.com/photo-1564013799919-ab600027ffc6?w=1600&q=80','https://images.unsplash.com/photo-1600566753190-17f0baa2a6c3?w=1600&q=80'], description: 'Villa contemporaine meublée, piscine, jardin clos, à 10 min des écoles internationales.', features: ['Meublée','Piscine privée','Fibre 1 Gbps','Bail 12 ou 24 mois'], tags: ['Meublée'], agent: agentLaure, featured: true, new: true, listedAt: new Date('2026-05-09') },
    { id: 'rent-tam', reference: 'LOC-TAM-002', title: 'Villa pieds dans l\'eau — Tamarin', titleEn: 'Beachfront villa — Tamarin', type: 'Villa', transaction: 'rent', price: 6500, location: 'Tamarin', region: 'Ouest', surface: 340, landSurface: 950, rooms: 5, bedrooms: 4, bathrooms: 4, parking: 3, yearBuilt: 2024, eligibility: 'Location — non éligible Residence Permit', images: ['https://images.unsplash.com/photo-1613977257363-707ba9348227?w=1600&q=80','https://images.unsplash.com/photo-1613553423824-58a4a08fcb98?w=1600&q=80'], description: 'Villa neuve en première ligne sur la baie de Tamarin.', features: ['Accès plage privée','Meublée haut de gamme','Piscine miroir','4 suites'], tags: ['Plage'], agent: agentElodie, featured: true, new: true, listedAt: new Date('2026-05-06') },
    { id: 'rent-per', reference: 'LOC-PER-003', title: 'Appartement 3 pièces meublé — Pereybère', titleEn: '3-room furnished apartment — Pereybère', type: 'Appartement', transaction: 'rent', price: 1850, location: 'Pereybère', region: 'Nord', surface: 110, rooms: 3, bedrooms: 2, bathrooms: 2, parking: 1, yearBuilt: 2021, eligibility: 'Location — non éligible Residence Permit', images: ['https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?w=1600&q=80','https://images.unsplash.com/photo-1560448204-e02f11c3d0e2?w=1600&q=80'], description: 'Appartement 2 chambres meublé à 5 min à pied de la plage de Pereybère.', features: ['Meublé','Terrasse','Piscine commune','À 5 min de la plage'], tags: [], agent: agentLaure, featured: false, new: false, listedAt: new Date('2026-04-30') },
    { id: 'rent-fef', reference: 'LOC-FEF-004', title: 'Duplex 4 pièces front de mer — Flic-en-Flac', titleEn: 'Beachfront 4-room duplex', type: 'Duplex', transaction: 'rent', price: 3200, location: 'Flic-en-Flac', region: 'Ouest', surface: 180, rooms: 4, bedrooms: 3, bathrooms: 2, parking: 2, yearBuilt: 2019, eligibility: 'Location — non éligible Residence Permit', images: ['https://images.unsplash.com/photo-1493809842364-78817add7ffb?w=1600&q=80','https://images.unsplash.com/photo-1560448204-e02f11c3d0e2?w=1600&q=80'], description: 'Duplex en location longue durée à Flic-en-Flac, pieds dans l\'eau.', features: ['Pieds dans l\'eau','Meublé','Piscine commune','3 chambres'], tags: [], agent: agentLaure, featured: false, new: false, listedAt: new Date('2026-05-05') },
    { id: 'rent-mka', reference: 'LOC-MKA-005', title: 'Appartement neuf 3 pièces — Moka', titleEn: 'Brand-new 3-room apartment — Moka', type: 'Appartement', transaction: 'rent', price: 1650, location: 'Moka', region: 'Centre', surface: 125, rooms: 3, bedrooms: 2, bathrooms: 2, parking: 1, yearBuilt: 2023, eligibility: 'Location — non éligible Residence Permit', images: ['https://images.unsplash.com/photo-1600121848594-d8644e57abab?w=1600&q=80','https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?w=1600&q=80'], description: 'Appartement neuf au sein d\'une Smart City à Moka.', features: ['Neuf 2023','Smart City','Salle de sport','Proche Cybercity'], tags: ['Smart City'], agent: agentKarim, featured: false, new: false, listedAt: new Date('2026-04-18') },
  ];

  for (const p of properties) {
    await prisma.property.upsert({ where: { id: p.id }, update: {}, create: p });
  }
  console.log(`    properties: ${properties.length}`);

  /* ------------------------------------------------------------- SERVICES */
  const services = [
    { id: 's-notaire-1',    name: 'Maître Joubert · Notaire à Grand Baie', category: 'Notaire',            description: "Notaire spécialisé dans les acquisitions immobilières PDS/IRS pour expatriés. 18 ans d'expérience à Maurice.", contact: { phone: '+230 5 422 18 30', email: 'contact@joubert-notaire.mu', website: 'https://example.mu' }, location: 'Grand Baie', rating: 4.9, reviews: 87,  subscription: 'premium',  image: 'https://images.unsplash.com/photo-1521791136064-7986c2920216?w=800&q=80' },
    { id: 's-agence-1',     name: 'OMEGA Premium Real Estate',             category: 'Agence immobilière', description: 'Agence partenaire OMEGA. Acquisition, gestion locative et conciergerie premium à l\'île Maurice.', contact: { phone: '+230 5 720 14 22', email: 'contact@omega.mu', website: 'https://omega.mu' }, location: 'Grand Baie', rating: 5.0, reviews: 142, subscription: 'premium', image: 'https://images.unsplash.com/photo-1560518883-ce09059eeffa?w=800&q=80' },
    { id: 's-avocat-1',     name: 'Cabinet Lefèvre · Droit des affaires',   category: 'Avocat',             description: 'Spécialiste fiscalité internationale, Occupation Permit et structures offshore mauriciennes.', contact: { phone: '+230 5 311 09 22', email: 'lefevre@avocat.mu' }, location: 'Port-Louis', rating: 4.8, reviews: 53,  subscription: 'standard', image: 'https://images.unsplash.com/photo-1589994965851-a8f479c573a9?w=800&q=80' },
    { id: 's-demenageur-1', name: 'Indian Ocean Movers',                   category: 'Déménagement',       description: 'Déménagement international Europe ↔ Maurice. Devis sous 48h, dédouanement et stockage inclus.',  contact: { phone: '+230 5 911 04 73', email: 'hello@iom.mu', website: 'https://example.mu' }, location: 'Port-Louis', rating: 4.7, reviews: 31, subscription: 'standard', image: 'https://images.unsplash.com/photo-1600518464441-9154a4dea21b?w=800&q=80' },
    { id: 's-ecole-1',      name: 'Westcoast International School',         category: 'École internationale', description: 'Programme Cambridge IGCSE / A-Level, maternelle à terminale. Bilingue FR/EN.',  contact: { phone: '+230 401 6000', email: 'admissions@westcoast.mu', website: 'https://westcoast.mu' }, location: 'Flic-en-Flac', rating: 4.8, reviews: 96, subscription: 'premium', image: 'https://images.unsplash.com/photo-1503676260728-1c00da094a0b?w=800&q=80' },
    { id: 's-transport-1',  name: 'OMEGA Mobility',                        category: 'Transport',          description: 'Transferts aéroport, location longue durée avec chauffeur. Flotte premium.',  contact: { phone: '+230 5 720 99 11', email: 'mobility@omega.mu' }, location: 'Plaisance', rating: 4.9, reviews: 64, subscription: 'standard', image: 'https://images.unsplash.com/photo-1502877338535-766e1452684a?w=800&q=80' },
    { id: 's-banque-1',     name: 'MCB · Expat Banking',                    category: 'Banque',             description: 'Service dédié expatriés : compte multi-devises, financement immobilier non-résident.', contact: { phone: '+230 202 5000', email: 'expats@mcb.mu', website: 'https://mcb.mu' }, location: 'Port-Louis', rating: 4.6, reviews: 211, subscription: 'premium', image: 'https://images.unsplash.com/photo-1601597111158-2fceff292cdc?w=800&q=80' },
    { id: 's-medecin-1',    name: 'Wellkin Hospital · Médecins anglophones',category: 'Santé',              description: 'Cliniques privées avec médecins francophones et anglophones. Convention assurances.',  contact: { phone: '+230 605 1000', email: 'info@wellkin.mu', website: 'https://wellkin.mu' }, location: 'Moka', rating: 4.7, reviews: 178, subscription: 'standard', image: 'https://images.unsplash.com/photo-1538108149393-fbbd81895907?w=800&q=80' },
  ];
  for (const s of services) {
    await prisma.service.upsert({ where: { id: s.id }, update: {}, create: s });
  }
  console.log(`    services: ${services.length}`);

  /* ---------------------------------------------------------------- GUIDES */
  const guides = [
    {
      id: 'g-visa', slug: 'visa-premium-residence',
      title: 'Visa, Premium Travel & Permis de Résidence (2026)',
      titleEn: 'Visa, Premium Travel & Residence Permits (2026)',
      category: 'Administratif', icon: 'FileText', color: 'sky',
      coverImage: 'https://images.unsplash.com/photo-1521295121783-8a321d551ad2?w=1200&q=80',
      description: "Visas, Occupation Permit, Premium Travel Visa, Permanent Residence Permit (PRP) — règles 2026, seuils, délais et pièges courants.",
      descriptionEn: 'Visas, Occupation Permit, Premium Travel Visa, PRP — 2026 rules, thresholds and pitfalls.',
      readTime: 12,
      steps: [
        { title: '1. Identifier la bonne catégorie de permis', body: "L'EDB délivre l'Occupation Permit (investisseur / professionnel / self-employed / retraité) tandis que le Passport & Immigration Office gère le Premium Travel Visa et les visas touristiques. Le PRP (Permanent Residence Permit) est désormais valable 20 ans, renouvelable une fois." },
        { title: '2. Vérifier les seuils de revenus (Budget 2025-2026)', body: "Occupation Permit Professional : salaire mensuel brut minimum 30 000 MUR. Investor : transfert initial de 50 000 USD. Self-Employed : 35 000 USD. Retired Non-Citizen (50+ ans) : 2 000 USD/mois ou 24 000 USD/an virés sur un compte mauricien." },
        { title: '3. Préparer un dossier sans accroc', body: "Passeport (validité > 18 mois), CV, casier judiciaire de moins de 6 mois apostillé/légalisé, certificat médical (test VIH inclus), assurance santé internationale couvrant Maurice, business plan si Investor/Self-Employed, contrat de travail si Professional." },
        { title: '4. Déposer en ligne via le portail EDB', body: "Tout est dématérialisé sur edbmauritius.org. Comptez 10-15 jours pour le Premium Visa, 3 à 8 semaines pour l'Occupation Permit, 4 à 8 mois pour le PRP. Suivez l'avancement via le numéro de dossier." },
        { title: '5. Réception et activation', body: "Une fois la lettre d'approbation reçue, présentez-vous au Passport & Immigration Office à Port-Louis avec passeport, photo, frais de stamping (~1 000 MUR). Le permis est apposé physiquement dans le passeport." },
        { title: '6. Renouvellement et conditions de maintien', body: "Permis valides 10 ans (Occupation) ou 20 ans (PRP). Pour rester en règle : maintien des seuils de revenu/CA, déclarations fiscales à jour, pas de sortie continue > 180 jours sauf dérogation." },
        { title: '7. Faire venir la famille (dépendants)', body: "Conjoint et enfants -24 ans bénéficient d'un permis dépendant adossé au principal. Joindre acte de mariage, actes de naissance, traductions assermentées français/anglais." },
      ],
      tips: [
        "Le Premium Travel Visa donne droit à 1 an de séjour renouvelable sans imposition sur revenus étrangers non rapatriés — idéal pour télétravailleurs.",
        "Faire faire l'apostille (La Haye) sur le casier judiciaire AVANT le départ : impossible à distance.",
        "Les règles ont été durcies en 2025 : seuils plus élevés, contrôles d'activité réelle pour les Investor permits.",
        "Conserver toutes les preuves de virement (2 000 USD/mois pour le retirement permit) — la MRA peut auditer.",
        "Le PRP n'ouvre PAS automatiquement la citoyenneté : il faut 5 ans de résidence continue puis demande séparée.",
        "Anticiper la date de stamping : votre permis n'est actif qu'une fois physiquement collé dans le passeport.",
      ],
    },
    {
      id: 'g-fiscalite', slug: 'fiscalite-expatries',
      title: 'Fiscalité des expatriés à Maurice (2026)',
      titleEn: 'Mauritius tax for expats (2026)',
      category: 'Finance', icon: 'Calculator', color: 'emerald',
      coverImage: 'https://images.unsplash.com/photo-1554224155-6726b3ff858f?w=1200&q=80',
      description: "Le tax bracket à 12,5 % (Finance Act 2025), les règles de résidence fiscale, la CSG, la TVA, le DTA et les pièges à éviter.",
      descriptionEn: 'The 12.5% bracket (Finance Act 2025), tax residency, CSG, VAT, DTA, and common pitfalls.',
      readTime: 14,
      steps: [
        { title: '1. Comprendre la résidence fiscale', body: "Vous êtes résident fiscal mauricien si : (a) votre domicile est à Maurice OU (b) vous y avez passé 183 jours dans l'année OU (c) 270 jours cumulés sur les 2 années précédentes. Le résident est imposé sur les revenus mondiaux, mais les revenus étrangers ne sont taxés que s'ils sont rapatriés à Maurice." },
        { title: '2. Connaître les tranches d\'IR (Finance Act 2025)', body: "Le système flat 15 % a été abandonné en 2023 puis simplifié en 2025 en 3 tranches : 0 % jusqu'à 390 000 MUR, 10 % jusqu'à 1 000 000 MUR, 12,5 % de 1 000 001 à 1 500 000 MUR, 15 % au-delà. Une CSG (Contribution Sociale Généralisée) s'applique aussi aux salaires." },
        { title: '3. Calculer son Income Exemption Threshold (IET)', body: "Abattement annuel selon situation familiale : célibataire 390 000 MUR, couple sans enfant 500 000 MUR, +1 enfant +60 000 MUR jusqu'au 4e. Réduit pour les revenus > 1 000 000 MUR." },
        { title: '4. Déclarer ses revenus (année fiscale 1er juillet — 30 juin)', body: "Déclaration en ligne sur mra.mu avant le 30 septembre. Paiement étalé possible. PAYE retenu à la source par l'employeur. Joindre TDS certificates, justificatifs de dons, intérêts d'emprunt logement." },
        { title: '5. Profiter des conventions fiscales (DTA)', body: "Maurice a signé plus de 45 conventions de non-double imposition (France, Belgique, Suisse, UK, Allemagne, Afrique du Sud...). Demander un Tax Residency Certificate (TRC) à la MRA pour éviter la double imposition." },
        { title: '6. Gérer la TVA (VAT)', body: "Taux standard 15 %. Obligatoire si CA > 6 000 000 MUR/an. Déclaration mensuelle ou trimestrielle. Beaucoup de services aux non-résidents sont 0-rated." },
        { title: '7. Anticiper la sortie de la résidence française', body: "Pour les Français : formulaire 2042 NR, déclaration de départ, attention à l'exit tax si plus-values latentes > 800 000 € sur titres. Conserver preuves de domicile mauricien (factures EDB, contrat de bail, scolarité enfants)." },
        { title: '8. Optimiser via le Premium Travel Visa', body: "Sous Premium Visa, les revenus étrangers NON rapatriés ne sont pas imposés. Stratégie : maintenir un compte non-mauricien pour l'épargne et ne rapatrier que ce qui sert au train de vie." },
      ],
      tips: [
        "Tenir un journal des entrées/sorties (boarding passes, tampons) — la MRA peut demander à prouver les 183 jours.",
        "Ouvrir un compte multi-devises (MCB Foreign Currency) pour limiter les frais de change lors des rapatriements.",
        "Les sociétés tirant +50 % de leur CA en devises étrangères devront payer leur IS en devises (nouveauté Budget 2025-26).",
        "Le Tax Residency Certificate (TRC) coûte ~500 MUR et se demande en ligne — indispensable pour invoquer un DTA.",
        "Les plus-values mobilières (actions, crypto sur compte perso) ne sont PAS imposées à Maurice — un vrai avantage.",
        "Bien distinguer revenus de source mauricienne (toujours taxés) et revenus étrangers (taxés uniquement si rapatriés).",
        "Consulter un fiscaliste mauricien la 1re année : compter 500-1 500 EUR mais retour sur investissement immédiat.",
      ],
    },
    {
      id: 'g-logement', slug: 'trouver-logement',
      title: 'Trouver un logement à Maurice — quartiers, prix, démarches (2026)',
      titleEn: 'Finding a home in Mauritius — areas, prices, process (2026)',
      category: 'Immobilier', icon: 'Home', color: 'teal',
      coverImage: 'https://images.unsplash.com/photo-1582719508461-905c673771fd?w=1200&q=80',
      description: "Grand Baie, Tamarin, Black River, Moka : prix réels, schémas PDS/IRS/RES/Smart City, plateformes fiables et pièges courants.",
      descriptionEn: 'Grand Baie, Tamarin, Black River, Moka — real prices, PDS/IRS/RES/Smart City schemes.',
      readTime: 13,
      steps: [
        { title: '1. Choisir sa zone (selon profil)', body: "NORD (Grand Baie, Pereybère, Pointe aux Canonniers) : la plus grande communauté expat, vie nocturne, services. OUEST (Tamarin, Black River, Flic-en-Flac) : famille, lagons calmes, écoles internationales. CENTRE (Moka, Floréal) : altitude, plus frais, Smart Cities modernes. SUD (Bel Ombre, Riambel) : isolé, ultra-premium." },
        { title: '2. Connaître les prix réels (Mauritius Real Estate Index 2026)', body: "Bonne nouvelle : -5,3 % sur les loyers expat en 2026 (1re baisse depuis 5 ans). 2-pièces à Grand Baie : 60 000-70 000 MUR (~1 150-1 350 €). 2-3 pièces Tamarin/Black River : 500-2 500 USD/mois selon standing. Budget confortable : 65 000-110 000 MUR/mois tout compris." },
        { title: '3. Comprendre les schémas pour acheter en tant que non-citoyen', body: "PDS (Property Development Scheme) : depuis 2015, projets neufs > 500 000 USD ouverts aux étrangers, donne droit à un permis de résidence pour la famille. IRS / RES : anciens schémas (encore en stock), villas haut de gamme. Smart City : projets urbains intégrés (Moka, Cap Tamarin). G+2 : appartements en copropriété, dès 375 000 USD." },
        { title: '4. Choisir la bonne plateforme', body: "Propertycloud.mu (le plus complet), Lexpressproperty.com, Mauritius.com, Pam Golding, Park Lane Properties. Éviter Facebook Marketplace : nombreuses arnaques signalées." },
        { title: '5. Visiter intelligemment', body: "Visiter en saison humide (janv-mars) pour détecter humidité, traces d'eau. Tester la 4G/fibre sur place (Mauritius Telecom / Emtel / MyT). Vérifier l'orientation (sud-est = vent dominant frais). Demander les factures EDB des 6 derniers mois." },
        { title: '6. Négocier et formaliser', body: "Marge typique 5-10 %. Bail de 12 mois renouvelable, caution 2 mois, état des lieux signé. Pour un achat : compromis devant notaire mauricien (frais d'acte 5-8 % du prix). Délai standard 60-90 jours entre compromis et acte authentique." },
        { title: '7. Brancher les utilités', body: "Électricité : Central Electricity Board (CEB). Eau : Central Water Authority (CWA). Internet : Mauritius Telecom MyT (fibre dispo dans 90 % des zones expat). Ordures : Mairie locale, généralement inclus dans charges en copropriété." },
        { title: '8. Anticiper les frais cachés', body: "Charges de copropriété (syndic) : 3 000-12 000 MUR/mois selon résidence avec piscine/gardien. Land Transfer Tax à l'achat : 5 %. Registration Duty : 5 % côté acquéreur. Taxe foncière municipale annuelle (selon arrondissement)." },
      ],
      tips: [
        "La saison cyclonique (nov-avril) : vérifier la résistance des baies vitrées et l'évacuation des eaux.",
        "En location longue durée, exiger le PIN du compteur EDB pour suivre votre conso en temps réel.",
        "Le 'sud sauvage' (Souillac, Bel Ombre) reste 30-40 % moins cher mais isolé : à éviter si on n'a pas de voiture.",
        "Toujours faire vérifier le titre foncier par un notaire AVANT toute remise d'argent.",
        "Les villas en bord de lagon coûtent x2-x3 par rapport à 500m à l'intérieur : le calcul est souvent vite fait.",
        "La fibre optique est disponible quasi partout dans le Nord/Ouest, mais quelques zones (Tamarin haut, La Mivoie) sont encore en 4G uniquement.",
        "Pour louer rapidement : Propertycloud + agent local valent toujours mieux que de chercher seul.",
      ],
    },
    {
      id: 'g-banque', slug: 'ouvrir-compte-bancaire',
      title: 'Ouvrir un compte bancaire à Maurice',
      titleEn: 'Opening a bank account in Mauritius',
      category: 'Finance', icon: 'Landmark', color: 'indigo',
      coverImage: 'https://images.unsplash.com/photo-1601597111158-2fceff292cdc?w=1200&q=80',
      description: "MCB, SBM, Absa, AfrAsia, Bank One, MauBank : comparatif, dossier exigé et délais d'ouverture.",
      descriptionEn: 'MCB, SBM, Absa, AfrAsia, Bank One, MauBank — comparison, paperwork, timing.',
      readTime: 9,
      steps: [
        { title: '1. Choisir entre compte résident et non-résident', body: "Compte non-résident : ouvrable AVANT l'obtention du permis de résidence, plafonné et plus cher en frais. Compte résident : standard mauricien, accès complet (cartes, MUR + devises, prêts), uniquement avec permis OP/PRP/Premium Visa." },
        { title: '2. Comparer les banques', body: "MCB (Mauritius Commercial Bank) : la plus grande, meilleur réseau ATM, app Juice excellente. SBM (State Bank of Mauritius) : public, frais bas, bonne carte premium SBM World Elite. Absa : ex-Barclays, bilingue, bon pour transferts internationaux. AfrAsia : private banking pour HNWI, seuils élevés. Bank One : moderne, app rapide. MauBank : moins cher mais service inégal." },
        { title: '3. Préparer le dossier complet', body: "Passeport, permis de résidence (ou Pre-approval EDB), justificatif d'adresse à Maurice (bail ou EDB bill récent), 2 lettres de référence bancaire de votre banque actuelle, source des fonds (3 derniers bulletins de salaire ou contrat de travail), CV pour les private banking." },
        { title: '4. Prendre rendez-vous physique', body: "La présence en agence reste obligatoire pour la signature et la prise de spécimen. Compter 1h30. La carte arrive par courrier en 7-10 jours. L'e-banking est activé en moyenne en 48h." },
        { title: '5. Configurer multi-devises', body: "Ouvrir simultanément MUR + EUR (ou USD). MCB Foreign Currency Account : minimum 1 000 EUR, frais maintenance 5 EUR/mois. Permet de recevoir des virements internationaux sans conversion forcée." },
        { title: '6. Activer les paiements quotidiens', body: "Apps incontournables : Juice by MCB (paiements QR, transferts P2P instantanés), SBM Mobile, my.t money. Cartes Visa/Mastercard acceptées partout en zones expat ; cash encore utile dans les petits villages." },
      ],
      tips: [
        "MCB Juice est le standard de facto pour payer entre particuliers : 90 % des Mauriciens et expats l'utilisent.",
        "Demander la carte Visa Platinum / SBM World Elite : assurances voyage incluses, lounges aéroport, sans frais à l'étranger.",
        "Pour un premier virement entrant > 500 000 MUR, prévenir la banque pour fluidifier le compliance check.",
        "Les transferts SEPA depuis l'Europe arrivent en 24-72h, frais 5-25 EUR. Wise/Revolut souvent moins cher pour les petits montants.",
        "Toujours conserver le SWIFT (Bank Reference Number) pour preuve fiscale (rapatriement / DTA).",
        "Les comptes en private banking (AfrAsia) imposent un dépôt min 250 000 USD mais ouvrent des opportunités fonds offshore.",
      ],
    },
    {
      id: 'g-sante', slug: 'systeme-sante',
      title: 'Système de santé & assurance internationale',
      titleEn: 'Healthcare system & international insurance',
      category: 'Santé', icon: 'HeartPulse', color: 'rose',
      coverImage: 'https://images.unsplash.com/photo-1538108149393-fbbd81895907?w=1200&q=80',
      description: "Cliniques privées, hôpitaux publics, assurances April/Cigna/MSH/AXA et urgences : tout ce qu'il faut prévoir avant l'arrivée.",
      descriptionEn: 'Private clinics, public hospitals, international insurance and emergencies.',
      readTime: 9,
      steps: [
        { title: '1. Comprendre la dualité public/privé', body: "Hôpitaux publics (Dr Jeetoo à Port-Louis, SSRN à Pamplemousses, Victoria à Candos, Flacq) : gratuits même pour les non-citoyens, mais files longues, qualité variable. Cliniques privées (Wellkin, Apollo Bramwell, Clinique Darné, C-Care) : standards internationaux, factures à régler immédiatement (ou via assurance)." },
        { title: '2. Souscrire une assurance santé internationale AVANT l\'arrivée', body: "April International : la plus populaire chez les francophones, devis en 24h, primes 80-300 €/mois selon âge/options. Cigna Global : top niveau pour USA-monde, 150-500 €/mois. MSH International, AXA Global : alternatives sérieuses. Vérifier que Maurice est dans la zone couverte et que le rapatriement sanitaire est inclus." },
        { title: '3. Identifier les cliniques de référence', body: "Wellkin Hospital (Moka) — la plus moderne, urgences 24/7, plateau technique premium. Apollo Bramwell (Moka) — chaîne indienne, spécialités lourdes, oncologie. Clinique Darné (Floréal) — historique, généraliste solide. C-Care Darné / C-Care Wellkin — désormais sous même groupe. Fortis Clinique Darné — chaîne maintenant Fortis." },
        { title: '4. Trouver un médecin traitant', body: "Demander à votre assurance la liste des praticiens conventionnés. La plupart des cliniques privées proposent un GP en accès direct (200-500 MUR la consultation). Les spécialistes : 1 000-2 500 MUR par consultation." },
        { title: '5. Connaître les numéros d\'urgence', body: "SAMU : 114. Police : 999. Pompiers : 115. Helpline 24/7 de votre assurance internationale (sauvegarder dans Favorites). Veillez à toujours avoir une CB internationale active : les cliniques préfacturent." },
        { title: '6. Gérer les médicaments', body: "Pharmacies de garde dispo via mra.mu/pharmacies. Beaucoup d'équivalents génériques moins chers que les originaux européens. Apporter ses ordonnances traduites en anglais pour les traitements chroniques. Certains médicaments (psychotropes lourds, opiacés) nécessitent une autorisation spéciale d'importation." },
      ],
      tips: [
        "Les morsures de chien errant doivent déclencher un protocole rage : aller IMMÉDIATEMENT à Victoria Hospital (Candos).",
        "L'eau du robinet est potable dans la plupart des zones expat mais beaucoup filtrent par habitude.",
        "Risques saisonniers : dengue (saison des pluies), chikungunya — répulsif moustique permanent.",
        "Les hôpitaux publics sont gratuits MÊME pour les expats : utile si urgence et carte assurance indisponible.",
        "Vaccins recommandés : hépatite A, typhoïde, tétanos à jour, rage si exposition rurale.",
        "Téléconsultation : Doctorbox.mu (FR/EN), pratique pour renouveler ordonnance sans déplacement.",
      ],
    },
    {
      id: 'g-ecole', slug: 'ecoles-internationales',
      title: 'Scolariser ses enfants — écoles internationales 2026',
      titleEn: 'Schooling your kids — international schools 2026',
      category: 'Éducation', icon: 'GraduationCap', color: 'amber',
      coverImage: 'https://images.unsplash.com/photo-1503676260728-1c00da094a0b?w=1200&q=80',
      description: "Lycée français, Cambridge/IB (Northfields, Le Bocage, Westcoast), tarifs, listes d'attente et stratégie d'admission.",
      descriptionEn: 'French Lycée, Cambridge / IB schools, fees, waiting lists.',
      readTime: 11,
      steps: [
        { title: '1. Cartographier les filières', body: "Filière française (programme MEN) : Lycée des Mascareignes (Moka), Lycée Labourdonnais (Curepipe), École du Centre, Paul et Virginie. Filière britannique/Cambridge : Westcoast International, Northfields International, Le Bocage International (aussi IB). Filière IB pure : Le Bocage IB. Filière américaine : International Preparatory School (IPS)." },
        { title: '2. Comparer les coûts 2026', body: "Lycée français (homologué AEFE) : 4 000-7 500 €/an + frais d'inscription. Northfields : 8 000-13 000 €/an + uniforme + bus. Le Bocage : 9 000-15 000 €/an. Westcoast (Mont Roches/Black River) : 7 000-12 000 €/an. IPS Floréal : 8 500-13 000 €/an. Frais d'inscription one-shot : 500-2 500 €." },
        { title: '3. Anticiper les listes d\'attente (capitales)', body: "Northfields/Le Bocage : afficher complet 12-18 mois à l'avance pour Year 4-6. Lycée français : inscriptions ouvertes janvier-mars pour rentrée août. Astuce : démarrer la procédure dès la réservation du déménagement, même sans logement définitif." },
        { title: '4. Constituer le dossier', body: "Livret scolaire 2 dernières années, bulletins traduits (assermenté si exigé), lettre de motivation parents + enfant pour les écoles IB, certificat médical à jour, photo, copie passeport. Certaines écoles demandent un test d'admission (anglais/maths) ou un entretien Zoom." },
        { title: '5. Tenir compte de la localisation', body: "Le Bocage = Moka (idéal Tamarin-Moka via M3). Northfields = Mapou (Nord, plutôt Grand Baie). Westcoast = Black River. IPS = Floréal. Compter 30-60 min de bus matin/soir : check si bus scolaire (Northfields, Le Bocage proposent réseau)." },
        { title: '6. Préparer l\'enfant', body: "Si transition français → anglais : prévoir summer school (juin-juillet) ou tuteur dès l'arrivée. Beaucoup d'enfants francophones rejoignent Westcoast/Northfields après 1-2 ans de Lycée français — c'est devenu un parcours standard." },
      ],
      tips: [
        "Westcoast (Mont Roches) excelle en bilinguisme et est très demandée par les familles franco-anglo-saxonnes.",
        "Le Bocage IB est le choix premium pour viser les universités anglo-saxonnes, mais cher.",
        "Le Lycée des Mascareignes (Moka, AEFE) a le meilleur taux de réussite au bac depuis 5 ans.",
        "Pas de cantine type France dans la plupart des écoles : prévoir lunchbox quotidien.",
        "L'année scolaire britannique démarre fin août/début septembre ; l'IB tourne aussi sur ce calendrier.",
        "Demander à visiter sur site (open day) AVANT inscription — la photo Instagram ne suffit jamais.",
      ],
    },
    {
      id: 'g-permis', slug: 'permis-de-conduire',
      title: 'Permis de conduire & véhicule à Maurice (2026)',
      titleEn: 'Driving license & car ownership in Mauritius (2026)',
      category: 'Mobilité', icon: 'Car', color: 'violet',
      coverImage: 'https://images.unsplash.com/photo-1502877338535-766e1452684a?w=1200&q=80',
      description: "Conversion du permis, location, achat d'occasion, importation, nouveau système à points CRTO 2026.",
      descriptionEn: 'License conversion, rentals, used cars, importation, new CRTO points system 2026.',
      readTime: 9,
      steps: [
        { title: '1. Utiliser son permis étranger', body: "Permis français/UE valide pendant 4 semaines après l'arrivée. Pour rester plus longtemps : Permis International (à obtenir AVANT le départ) couvre 1 an. Ensuite : conversion au Traffic Branch (Line Barracks, Port-Louis)." },
        { title: '2. Convertir son permis au Traffic Branch', body: "Documents : passeport, permis original, photocopie certifiée, 4 photos, justificatif domicile, certificat médical (test de vue), formulaire Form B. Frais ~400 MUR. Délai 1-3 semaines. Pas d'examen pratique si permis EU/UK/AU/CA/US." },
        { title: '3. Connaître le nouveau système à points CRTO 2026', body: "Depuis janvier 2026 : chaque conducteur démarre avec 15 points sur 24 mois. Excès de vitesse, alcool, refus de priorité font perdre 2-6 points. À 0 point : suspension 3 mois minimum + stage. Apprendre la nouvelle grille sur le site du Ministry of Transport." },
        { title: '4. Louer une voiture (court / moyen séjour)', body: "Âge minimum 21-25 ans selon agence, permis depuis +1 an obligatoire. Acteurs locaux : Maki Car Rental (réputé), Sixt, Avis, Europcar. Tarifs : 25-60 €/jour assurance comprise. CDW + Third-Party Liability inclus, mais franchise élevée — payer le rachat de franchise si possible." },
        { title: '5. Acheter une voiture (option recommandée long séjour)', body: "Privilégier les modèles japonais reconditionnés (Toyota Vitz/Aqua/Yaris, Suzuki Swift, Honda Fit) : faible conso, pièces dispo, revente facile. Sites : auto.mu, mauritius-cars.com, autocloud.mu. Compter 250 000-700 000 MUR pour un véhicule fiable d'occasion." },
        { title: '6. Importer son véhicule (à éviter sauf cas particulier)', body: "Coût explose depuis 2024 : droits d'accise 45-100 % de la valeur CIF selon cylindrée, + VAT 15 %, + freight, + registration. Sur EV : exemptions supprimées (15 % pour ≤180 kW, 25 % au-delà). Conduite à droite obligatoire (volant à droite). Limite d'âge véhicule importé (~4 ans)." },
        { title: '7. Assurer son véhicule', body: "Acteurs majeurs : Swan, Mauritius Union, NIC, La Prudence Mauricienne, MUA. Tier-3 (au tiers) min légal : 4 000-8 000 MUR/an. Tous risques : 25 000-60 000 MUR/an selon véhicule. Demander rabais 'no-claim bonus' si historique d'assurance à l'étranger." },
      ],
      tips: [
        "On roule à GAUCHE — pensez à le rappeler aux visiteurs qui louent une voiture.",
        "Évitez de conduire de nuit en zone rurale : chiens errants, vélos sans éclairage, animaux sauvages.",
        "La M1/M2/M3 (autoroutes) sont les seuls axes vraiment fluides aux heures de pointe.",
        "Toujours garer dans un parking surveillé en centre-ville (Port-Louis) : vols d'autoradio fréquents.",
        "Le 'horsepower tax' annuel est dû même sur une voiture peu utilisée — vérifier avant achat.",
        "Si accident : appeler la police (999) AVANT de bouger le véhicule, sinon l'assurance peut refuser la prise en charge.",
        "Pour les longs trajets : un GPS dédié vaut mieux que Google Maps qui se perd parfois dans les petits villages.",
      ],
    },
    {
      id: 'g-cout-vie', slug: 'cout-de-vie',
      title: 'Coût de la vie 2026 — chiffres réels par poste',
      titleEn: 'Cost of living 2026 — real numbers',
      category: 'Finance', icon: 'Wallet', color: 'lime',
      coverImage: 'https://images.unsplash.com/photo-1554224155-6726b3ff858f?w=1200&q=80',
      description: "Logement, courses, sorties, services : combien faut-il vraiment pour vivre confortablement à Maurice en 2026 ?",
      descriptionEn: 'Real 2026 numbers for housing, groceries, dining, services.',
      readTime: 8,
      steps: [
        { title: '1. Budget global', body: "Budget mensuel confortable célibataire : 1 500-2 000 USD (65 000-90 000 MUR). Couple sans enfant : 2 200-3 000 USD. Famille 4 personnes avec école internationale : 4 500-7 000 USD/mois — l'école et le loyer sont les deux postes structurants." },
        { title: '2. Logement', body: "Loyer 2P Grand Baie : 60 000-70 000 MUR. 3P villa Tamarin : 80 000-120 000 MUR. Charges (eau, électricité, internet, syndic) : 6 000-15 000 MUR. Ajouter clim : +2 000-4 000 MUR/mois en saison chaude." },
        { title: '3. Courses', body: "Panier hebdo couple : 4 000-6 000 MUR chez Winners/Intermart/Super U. Marché local (Quatre Bornes, Flacq) : -30 à -50 % sur fruits/légumes. Importé européen (fromage, vin, jambon) : x2 à x3 par rapport à la France." },
        { title: '4. Restaurants & sorties', body: "Repas resto local : 200-400 MUR. Resto expat plage : 600-1 500 MUR. Pizza/burger : 350-600 MUR. Bière locale (Phoenix) : 80-150 MUR. Café latte : 80-180 MUR." },
        { title: '5. Transport', body: "Plein essence (50L) : ~3 500 MUR (env. 70 MUR/L). Taxi Grand Baie → aéroport : 1 800-2 500 MUR. Bus public : 25-45 MUR le trajet. Location voiture moyen-séjour : 25-40 €/jour." },
        { title: '6. Services', body: "Femme de ménage 4h : 500-800 MUR. Jardinier 1/2 journée : 800-1 500 MUR. Coach sportif particulier 1h : 800-1 500 MUR. Babysitter horaire : 250-450 MUR." },
      ],
      tips: [
        "Acheter en saison (mangues d'oct-déc, ananas Victoria de juin-août) divise par 2-3 les prix.",
        "Les hypermarchés Winners/Intermart proposent des sections expat (fromage, charcuterie) à prix corrects.",
        "Les soins esthétiques (coiffeur, manucure, massage) sont 2-3x moins chers qu'en Europe.",
        "Le tabac est cher (cigarettes 250+ MUR le paquet) ; alcool importé taxé lourdement.",
        "La domesticité est accessible et structurante du quotidien : la plupart des familles ont une aide-ménagère 2-3 fois/semaine.",
      ],
    },
    {
      id: 'g-internet', slug: 'internet-telecoms',
      title: 'Internet, mobile & télécoms',
      titleEn: 'Internet, mobile and telecoms',
      category: 'Connectivité', icon: 'Wifi', color: 'cyan',
      coverImage: 'https://images.unsplash.com/photo-1535868463750-c78d9543614f?w=1200&q=80',
      description: "Forfaits MyT, Emtel, Chili : couverture, débits réels et offres expat.",
      descriptionEn: 'MyT, Emtel, Chili — coverage, real speeds and expat offers.',
      readTime: 5,
      steps: [
        { title: '1. Comparer les opérateurs', body: "Mauritius Telecom (MyT) : leader, meilleure fibre, app MyT app. Emtel : challenger, bonnes promos data mobile. Chili : MVNO low-cost." },
        { title: '2. Choisir son forfait fibre maison', body: "MyT Fiber 100 Mbps : ~1 200 MUR/mois. 500 Mbps : ~2 200 MUR. 1 Gbps : ~3 500 MUR. Installation en 3-10 jours selon zone. Equipement Wi-Fi 6 fourni." },
        { title: '3. Forfait mobile', body: "Postpaid Emtel ou MyT 30 GB + appels illimités : 600-900 MUR/mois. Prépayé eSIM touriste : 500 MUR pour 20 GB / 14 jours." },
        { title: '4. Astuces VPN / streaming', body: "Netflix MU manque de catalogue : VPN (NordVPN, Surfshark) très utilisé pour Netflix FR/US, Canal+, BBC iPlayer." },
      ],
      tips: [
        "Vérifier la fibre AVANT signature de bail : certaines villas en hauteur sont encore en ADSL.",
        "L'eSIM Emtel s'achète à l'aéroport en 5 min — pratique dès l'arrivée.",
        "Les coupures internet sont rares mais possibles en saison cyclonique : prévoir 4G partage de connexion comme backup.",
      ],
    },
    {
      id: 'g-faq', slug: 'faq-expats',
      title: 'FAQ expats — les 20 questions qu\'on se pose vraiment',
      titleEn: 'Expat FAQ — the 20 questions you really ask',
      category: 'Pratique', icon: 'HelpCircle', color: 'orange',
      coverImage: 'https://images.unsplash.com/photo-1499540633125-484965b60031?w=1200&q=80',
      description: "Climat, sécurité, langue, animaux, services à domicile, électricité : les réponses concrètes.",
      descriptionEn: 'Climate, safety, language, pets, domestic services, electricity.',
      readTime: 8,
      steps: [
        { title: 'Quelle langue parle-t-on vraiment ?', body: "Officiellement anglais (admin, école), français à l'oral (médias, commerces), créole mauricien au quotidien. Un expat francophone est immédiatement à l'aise." },
        { title: 'Maurice est-il sûr ?', body: "Oui — la criminalité violente reste rare comparée à la région. Précautions standards : ne pas laisser objets visibles en voiture, éviter Port-Louis seul la nuit. Cambriolages : présents mais évitables avec alarme + gardien." },
        { title: 'Quel climat sur l\'année ?', body: "Été austral (nov-avril) : chaud, humide, cyclones (saison de risque). Hiver austral (mai-oct) : agréable 22-28 °C, sec et venté. Microclimats marqués : Curepipe pluvieux, Grand Baie sec." },
        { title: 'Peut-on amener son animal ?', body: "Oui mais procédure stricte : puce ISO, rage à jour, titrage anticorps 3+ mois avant, traitement antiparasitaire 5 jours avant, permis d'importation Veterinary Services. Compter 4-8 mois de procédure pour un chien européen." },
        { title: 'Le voltage / les prises ?', body: "230 V / 50 Hz, prises type G (UK, 3 broches). Adaptateurs nécessaires depuis France/EU. Acheter sur place plutôt qu'importer électroménager." },
        { title: 'Trouver du personnel de maison ?', body: "Très accessible : 500-800 MUR pour 4h de ménage. Bouche-à-oreille communauté expat ou agences (Maids Direct, Belle Maison)." },
        { title: 'Faut-il payer en MUR ou en EUR ?', body: "Local : tout en MUR. Achat immobilier > 500 000 USD via schémas PDS : en devises. Loyer expat : souvent indexé EUR mais payé MUR au taux du jour." },
        { title: 'Quelle communauté expat ?', body: "~30 000 expats déclarés. Communautés FR (très active), ZA (Sud-Africains), UK, India, Madagascar. Groupes WhatsApp/Facebook par zone (Grand Baie Expats, Tamarin Family...)." },
        { title: 'Les cyclones, vraiment ?', body: "Saison nov-avril. En moyenne 1-2 cyclones impactants par an. Classe IV = confinement obligatoire. Les villas modernes sont conçues pour. Suivre Meteo Maurice (sur Twitter/X surtout)." },
        { title: 'Peut-on travailler à distance ?', body: "Oui, le Premium Travel Visa a été créé pour ça. Fibre solide dans zones expat. Décalage horaire +3 EU / +4 UK : idéal pour mid-day overlap." },
      ],
      tips: [
        "Apprendre 10 mots de créole transforme la relation avec les commerçants locaux.",
        "Garder un cash float de 5 000-10 000 MUR à la maison : utile en cas de coupure CB.",
        "L'humidité ronge l'électronique : utiliser des déshumidificateurs ou silica gel sur appareils sensibles.",
        "Le téléphone d'urgence universel : 999 (police), 114 (SAMU), 115 (pompiers).",
      ],
    },
  ];
  for (const g of guides) {
    await prisma.guide.upsert({ where: { id: g.id }, update: {}, create: g });
  }
  console.log(`    guides: ${guides.length}`);

  /* ----------------------------------------------------------------- POSTS */
  const postSeeds = [
    { id: 'p-seed-1', authorId: 'u-claire', content: "Premier mois à Tamarin : la fibre Mauritius Telecom a été activée en 4 jours, un record. Si quelqu'un cherche un électricien fiable pour installer une clim, je recommande Yan (whatsapp en MP) — propre, ponctuel, prix correct.", image: 'https://images.unsplash.com/photo-1582719508461-905c673771fd?w=1200&q=80', tag: 'Installation', createdAt: new Date('2026-05-11T08:24:00Z') },
    { id: 'p-seed-2', authorId: 'u-marc',   content: "Petite victoire administrative : Occupation Permit obtenu en 18 jours via l'EDB ! Le dossier a été accepté du premier coup. Astuce : faire traduire le casier judiciaire en France, ça gagne 2 semaines.", image: null, tag: 'Administratif', createdAt: new Date('2026-05-10T17:02:00Z') },
    { id: 'p-seed-3', authorId: 'u-sophie', content: "Bonne adresse du week-end : « La Table de Patrick », petit restaurant créole tenu en famille à Flic-en-Flac. Vivaneau grillé, rougail saucisses maison, addition à 800 MUR pour 2. À tester !", image: 'https://images.unsplash.com/photo-1504674900247-0877df9cc836?w=1200&q=80', tag: 'Lifestyle', createdAt: new Date('2026-05-09T19:50:00Z') },
    { id: 'p-seed-4', authorId: 'u-leo',    content: "Question ouverte aux parents : Northfields ou Le Bocage pour un CE2 ? On hésite, et les listes d'attente sont serrées. Vos retours ?", image: null, tag: 'École', createdAt: new Date('2026-05-08T10:14:00Z') },
    { id: 'p-seed-5', authorId: 'u-amelie', content: "Petite alerte : attention aux annonces immobilières trop alléchantes sur Facebook. J'ai failli verser un acompte à un faux propriétaire. Toujours passer par notaire et vérifier le titre foncier !", image: null, tag: 'Immobilier', createdAt: new Date('2026-05-07T14:30:00Z') },
  ];
  for (const p of postSeeds) {
    await prisma.post.upsert({ where: { id: p.id }, update: {}, create: p });
  }
  console.log(`    posts: ${postSeeds.length}`);

  /* --------------------------------------------------------- LEAD SAMPLES */
  const leadSeeds = [
    { id: 'l-seed-1', type: 'property', propertyId: 'ma7-1882',
      name: 'Antoine Lefranc', email: 'antoine.lefranc@example.com', phone: '+33 6 88 12 45 33',
      message: 'Intéressé par le penthouse Grand Baie — budget 2-3M€. Disponible pour visite semaine prochaine.',
      source: 'property-card', interest: 'real-estate', status: 'new',
      createdAt: new Date('2026-05-11T14:22:00Z') },
    { id: 'l-seed-2', type: 'general',  name: 'Marie-Hélène Cartier', email: 'mh.cartier@example.com', phone: '+33 6 12 99 04 22',
      message: 'Souhaite rejoindre la communauté avant son déménagement en septembre.',
      source: 'landing-section', interest: 'community', status: 'contacted',
      createdAt: new Date('2026-05-09T09:14:00Z') },
    { id: 'l-seed-3', type: 'service',  serviceId: 's-notaire-1',
      name: 'Pierre Lambert', email: 'p.lambert@example.com', phone: '+230 5 422 18 33',
      message: 'Devis pour acquisition PDS à Grand Baie. Compromis de vente prévu mi-juin.',
      source: 'service-directory', interest: 'service:s-notaire-1', status: 'new',
      createdAt: new Date('2026-05-12T11:08:00Z') },
  ];
  if (IS_PROD) {
    console.log('    leads: skipped in production');
  } else {
    for (const l of leadSeeds) await prisma.lead.upsert({ where: { id: l.id }, update: {}, create: l });
    console.log(`    leads: ${leadSeeds.length}`);
  }

  console.log('  ✔ seed complete.');
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(async () => { await prisma.$disconnect(); });
