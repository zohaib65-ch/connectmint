// Camp Guide seed for Stephanie (Dubai) and Birch Hollow (London). Phone numbers use reserved fictional ranges
// (UAE 555 range, UK Ofcom drama range 020 7946 0xxx). They are camp-configured data, never UI copy.

import type { RoleKey } from "@/lib/api/types";
import type { Block, EmergencyContact, GuideCategory, GuideContact, GuideFaq } from "@/lib/api/domains/guide/types";
import { elmGuideArticles } from "./ai";

export type SeedArticle = {
  id: string;
  campId: string;
  slug: string;
  title: string;
  category: GuideCategory;
  summary: string;
  updatedAt: string;
  revisedOn?: string;
  effectiveFrom?: string;
  revision?: number;
  published: boolean;
  /** Roles that may read it; undefined means every member. */
  audience?: RoleKey[];
  blocks: Block[];
  contacts?: GuideContact[];
  faqs?: GuideFaq[];
  showMapLink?: boolean;
  /** Contacts come from the camp's emergency contacts (GET …/guide/emergency-contacts). */
  emergency?: boolean;
};

export const STAFF_ROLES: RoleKey[] = ["camp_admin", "coordinator", "maintenance_crew", "household_staff"];

export const emergencyContactsSeed: Record<string, EmergencyContact[]> = {
  camp_alder: [
    {
      label: "Stephanie security office",
      phone: "+971 4 555 0142",
      note: "Main gate, staffed 24 hours",
    },
    {
      label: "Stephanie clinic",
      phone: "+971 4 555 0168",
      note: "Block B, open 7:00 to 22:00. Out of hours, call security.",
    },
  ],
  camp_birch: [],
};

export const guideSeed: SeedArticle[] = [
  {
    id: "ga_welcome_and_arrival",
    campId: "camp_alder",
    published: true,
    slug: "welcome-and-arrival",
    title: "Welcome and arrival",
    category: "about",
    summary: "Your first day at Stephanie: keys, gate passes, Wi-Fi and who to see.",
    updatedAt: "2026-09-02T06:30:00Z",
    showMapLink: true,
    blocks: [
      {
        type: "paragraph",
        spans: [
          {
            text: "Welcome to Stephanie. This page walks you through your first day, from collecting keys to getting online.",
          },
        ],
      },
      {
        type: "heading",
        level: 2,
        text: "Before you arrive",
      },
      {
        type: "list",
        ordered: false,
        items: [
          [
            {
              text: "Send your Emirates ID and tenancy number to the camp office so your gate pass is ready.",
            },
          ],
          [
            {
              text: "Tell us your arrival time if you land after 22:00. The night guard will hold your keys at the main gate.",
            },
          ],
        ],
      },
      {
        type: "heading",
        level: 2,
        text: "On the day",
      },
      {
        type: "list",
        ordered: true,
        items: [
          [
            {
              text: "Stop at the main gate on Al Khail Road. Security checks your ID and issues a temporary vehicle tag.",
            },
          ],
          [
            {
              text: "Collect your keys, access fob and welcome pack from the camp office in Block A (8:00 to 17:00, Sunday to Thursday).",
            },
          ],
          [
            {
              text: "Your house Wi-Fi details are on the card inside the welcome pack.",
            },
          ],
        ],
      },
      {
        type: "callout",
        tone: "info",
        spans: [
          {
            text: "The camp map shows the gates, the camp office, the clinic and the pool. Open it from the link below.",
          },
        ],
      },
      {
        type: "heading",
        level: 2,
        text: "Your first week",
      },
      {
        type: "paragraph",
        spans: [
          {
            text: "The Welcome wagon visits new households in the first week. You can also find them in ",
          },
          {
            text: "Committees",
            href: "/c/alder/committees",
          },
          {
            text: ".",
          },
        ],
      },
    ],
  },
  {
    id: "ga_facilities_hours",
    campId: "camp_alder",
    published: true,
    slug: "facilities-hours",
    title: "Facilities and opening hours",
    category: "about",
    summary: "Opening hours for the gym, pool, clubhouse, laundry and mini-market.",
    updatedAt: "2026-10-12T05:00:00Z",
    blocks: [
      {
        type: "paragraph",
        spans: [
          {
            text: "Hours change during Ramadan and in the summer heat. We post changes on Home first.",
          },
        ],
      },
      {
        type: "list",
        ordered: false,
        items: [
          [
            {
              text: "Gym (Block C): 5:30 to 23:00 every day",
            },
          ],
          [
            {
              text: "Pool: 7:00 to 21:00, closed Mondays 7:00 to 12:00 for cleaning",
            },
          ],
          [
            {
              text: "Clubhouse and library: 9:00 to 22:00",
            },
          ],
          [
            {
              text: "Laundry room: open 24 hours, quiet cycles only after 22:00",
            },
          ],
          [
            {
              text: "Mini-market: 7:00 to 23:00, delivery to your door from 9:00 to 21:00",
            },
          ],
        ],
      },
      {
        type: "callout",
        tone: "attention",
        spans: [
          {
            text: "From June to September the outdoor courts close between 11:00 and 16:00 because of the heat.",
          },
        ],
      },
    ],
  },
  {
    id: "ga_privacy_policy",
    campId: "camp_alder",
    published: true,
    slug: "privacy-policy",
    title: "Privacy policy",
    category: "policies",
    summary: "What CollabMint and the camp office keep about you, who sees it and how to change it.",
    updatedAt: "2026-08-20T08:00:00Z",
    revisedOn: "2026-08-20",
    revision: 3,
    blocks: [
      {
        type: "paragraph",
        spans: [
          {
            text: "This policy explains what Stephanie keeps about residents, staff and visitors, and how you control it.",
          },
        ],
      },
      {
        type: "heading",
        level: 2,
        text: "What we keep",
      },
      {
        type: "list",
        ordered: false,
        items: [
          [
            {
              text: "Your name, house number, contact details and household members",
            },
          ],
          [
            {
              text: "Gate and visitor logs for 90 days",
            },
          ],
          [
            {
              text: "Children's names and ages, visible only to their guardians, the bus team and camp admins",
            },
          ],
        ],
      },
      {
        type: "heading",
        level: 2,
        text: "Who can see it",
      },
      {
        type: "paragraph",
        spans: [
          {
            text: "Other residents see only what you choose in your privacy settings. You can change them any time in ",
          },
          {
            text: "Account",
            href: "/c/alder/account",
          },
          {
            text: ".",
          },
        ],
      },
      {
        type: "heading",
        level: 2,
        text: "Your rights",
      },
      {
        type: "paragraph",
        spans: [
          {
            text: "Ask the camp office for a copy of your data or to delete it. We answer within 30 days, in line with UAE data protection law.",
          },
        ],
      },
    ],
  },
  {
    id: "ga_code_of_conduct",
    campId: "camp_alder",
    published: true,
    slug: "code-of-conduct",
    title: "Community code of conduct",
    category: "policies",
    summary: "How we treat each other, the staff and shared spaces. Revision 4 takes effect next year.",
    updatedAt: "2026-11-18T07:00:00Z",
    revisedOn: "2026-11-15",
    effectiveFrom: "2027-01-01",
    revision: 4,
    blocks: [
      {
        type: "paragraph",
        spans: [
          {
            text: "Stephanie is home to families from more than 30 countries. This code keeps it a place where everyone feels welcome.",
          },
        ],
      },
      {
        type: "heading",
        level: 2,
        text: "We expect everyone to",
      },
      {
        type: "list",
        ordered: false,
        items: [
          [
            {
              text: "Treat neighbours, household staff and camp crew with respect",
            },
          ],
          [
            {
              text: "Keep posts on the wall and in groups friendly and on topic",
            },
          ],
          [
            {
              text: "Respect local laws and customs, including dress in shared areas",
            },
          ],
          [
            {
              text: "Report safety concerns to the camp office or security straight away",
            },
          ],
        ],
      },
      {
        type: "heading",
        level: 2,
        text: "What changes in revision 4",
      },
      {
        type: "paragraph",
        spans: [
          {
            text: "Revision 4 adds rules for e-scooters on internal roads and for posting photos of other people's children. It takes effect on 1 January.",
          },
        ],
      },
      {
        type: "callout",
        tone: "info",
        spans: [
          {
            text: "Repeated breaches can lead to a warning from the camp admin and, in serious cases, loss of facility access.",
          },
        ],
      },
    ],
  },
  {
    id: "ga_pets",
    campId: "camp_alder",
    published: true,
    slug: "pets",
    title: "Pets policy",
    category: "policies",
    summary: "Registering pets, leads in shared areas and where dogs can't go.",
    updatedAt: "2026-05-04T09:00:00Z",
    revisedOn: "2026-05-01",
    revision: 2,
    blocks: [
      {
        type: "paragraph",
        spans: [
          {
            text: "Cats and dogs are welcome. Register each pet with the camp office within 14 days of arrival, with its Dubai Municipality licence.",
          },
        ],
      },
      {
        type: "list",
        ordered: false,
        items: [
          [
            {
              text: "Dogs stay on a lead outside your garden.",
            },
          ],
          [
            {
              text: "Pets aren't allowed in the pool area, the clubhouse or the playgrounds.",
            },
          ],
          [
            {
              text: "Pick up after your dog. Bag dispensers are at every block entrance.",
            },
          ],
        ],
      },
    ],
  },
  {
    id: "ga_camp_office_contacts",
    campId: "camp_alder",
    published: true,
    slug: "camp-office-contacts",
    title: "Camp office and services",
    category: "contacts",
    summary: "Who to call for the camp office, maintenance, the bus desk and deliveries.",
    updatedAt: "2026-10-01T06:00:00Z",
    blocks: [],
    contacts: [
      {
        id: "c_office",
        name: "Camp office",
        role: "Gate passes, keys, general questions",
        phone: "+971 4 555 0100",
        email: "office@alder.example",
        hours: "Sunday to Thursday, 8:00 to 17:00",
      },
      {
        id: "c_maint",
        name: "Maintenance desk",
        role: "Repairs and faults (log urgent ones in Maintenance)",
        phone: "+971 4 555 0115",
        hours: "Every day, 7:00 to 19:00",
      },
      {
        id: "c_bus",
        name: "Bus desk",
        role: "School bus questions",
        email: "bus@alder.example",
        hours: "School days, 6:30 to 15:30",
      },
    ],
  },
  {
    id: "ga_emergency_contacts",
    campId: "camp_alder",
    published: true,
    slug: "emergency-contacts",
    title: "Emergency contacts",
    category: "contacts",
    summary: "Camp security and the clinic, staffed for emergencies.",
    updatedAt: "2026-11-01T06:00:00Z",
    emergency: true,
    blocks: [
      {
        type: "paragraph",
        spans: [
          {
            text: "If someone is in danger, call camp security first. They can reach any house within minutes and will guide emergency services in.",
          },
        ],
      },
    ],
  },
  {
    id: "ga_faqs",
    campId: "camp_alder",
    published: true,
    slug: "faqs",
    title: "Frequently asked questions",
    category: "faqs",
    summary: "Quick answers about guests, deliveries, the pool, the bus and moving out.",
    updatedAt: "2026-10-20T06:00:00Z",
    blocks: [],
    faqs: [
      {
        id: "guests",
        question: "Can my guests stay overnight?",
        answer: [
          {
            type: "paragraph",
            spans: [
              {
                text: "Yes. Register overnight guests with the gate at least a day ahead. Guests can stay up to 14 nights in a row.",
              },
            ],
          },
        ],
      },
      {
        id: "deliveries",
        question: "Where do deliveries go?",
        answer: [
          {
            type: "paragraph",
            spans: [
              {
                text: "Couriers leave parcels at the main gate. You get a notification when one arrives, and you collect it with your fob.",
              },
            ],
          },
        ],
      },
      {
        id: "pool-kids",
        question: "Can children use the pool on their own?",
        answer: [
          {
            type: "paragraph",
            spans: [
              {
                text: "Children under 12 need an adult in the pool area at all times. There is no lifeguard after 18:00.",
              },
            ],
          },
        ],
      },
      {
        id: "bus",
        question: "How do I sign up for the school bus?",
        answer: [
          {
            type: "paragraph",
            spans: [
              {
                text: "Guardians sign up in Bus. The bus desk confirms seats before each term.",
              },
            ],
          },
        ],
      },
      {
        id: "ac",
        question: "Who fixes the air conditioning?",
        answer: [
          {
            type: "paragraph",
            spans: [
              {
                text: "Log it in Maintenance with the urgency set to High in summer. The crew answers AC faults first from May to October.",
              },
            ],
          },
        ],
      },
      {
        id: "moving-out",
        question: "What do I do when I move out?",
        answer: [
          {
            type: "paragraph",
            spans: [
              {
                text: "Tell the camp office 30 days ahead. Return keys and fobs on your last day and book a final inspection.",
              },
            ],
          },
        ],
      },
    ],
  },
  {
    id: "ga_quiet_hours",
    campId: "camp_alder",
    published: true,
    slug: "quiet-hours",
    title: "Quiet hours",
    category: "rules",
    summary: "Quiet from 22:00 to 7:00, and until 9:00 on Fridays and Saturdays.",
    updatedAt: "2026-03-10T06:00:00Z",
    revisedOn: "2026-03-01",
    blocks: [
      {
        type: "paragraph",
        spans: [
          {
            text: "Keep noise down between ",
          },
          {
            text: "22:00 and 7:00",
            bold: true,
          },
          {
            text: " on weekdays and until ",
          },
          {
            text: "9:00",
            bold: true,
          },
          {
            text: " on Fridays and Saturdays.",
          },
        ],
      },
      {
        type: "list",
        ordered: false,
        items: [
          [
            {
              text: "No power tools or loud music in these hours.",
            },
          ],
          [
            {
              text: "Parties in gardens finish by 23:00 with the camp office's agreement.",
            },
          ],
        ],
      },
    ],
  },
  {
    id: "ga_pool_rules",
    campId: "camp_alder",
    published: true,
    slug: "pool-rules",
    title: "Pool rules",
    category: "rules",
    summary: "Supervision, swim wear, glass and what the lifeguard can ask you to do.",
    updatedAt: "2026-04-15T06:00:00Z",
    revisedOn: "2026-04-15",
    blocks: [
      {
        type: "list",
        ordered: false,
        items: [
          [
            {
              text: "A lifeguard is on duty from 9:00 to 18:00.",
            },
          ],
          [
            {
              text: "Children under 12 must be with an adult.",
            },
          ],
          [
            {
              text: "Swim wear only in the water. No glass anywhere in the pool area.",
            },
          ],
          [
            {
              text: "Follow the lifeguard's instructions. They can close the pool in lightning or a dust storm.",
            },
          ],
        ],
      },
    ],
  },
  {
    id: "ga_waste_and_recycling",
    campId: "camp_alder",
    published: true,
    slug: "waste-and-recycling",
    title: "Waste and recycling",
    category: "rules",
    summary: "Bin days, what goes in the green and blue bins, and bulky items.",
    updatedAt: "2026-06-02T06:00:00Z",
    revisedOn: "2026-06-01",
    showMapLink: true,
    blocks: [
      {
        type: "paragraph",
        spans: [
          {
            text: "General waste is collected every day except Friday. Recycling goes on Sunday and Wednesday.",
          },
        ],
      },
      {
        type: "list",
        ordered: false,
        items: [
          [
            {
              text: "Green bin: food and general waste, bagged",
            },
          ],
          [
            {
              text: "Blue bin: clean plastic, cans, paper and cardboard",
            },
          ],
          [
            {
              text: "Glass: the bottle bank next to the mini-market",
            },
          ],
        ],
      },
      {
        type: "paragraph",
        spans: [
          {
            text: "For furniture and other bulky items, book a free pickup with the maintenance desk. The camp map shows every bin store.",
          },
        ],
      },
    ],
  },
  {
    id: "ga_visitors_and_parking",
    campId: "camp_alder",
    published: true,
    slug: "visitors-and-parking",
    title: "Visitors and parking",
    category: "rules",
    summary: "Visitor passes, where guests park and the rules for parking on internal roads.",
    updatedAt: "2026-07-07T06:00:00Z",
    revisedOn: "2026-07-01",
    blocks: [
      {
        type: "paragraph",
        spans: [
          {
            text: "Each house has two allocated spaces. Visitors park in the P2 visitor car park by the main gate.",
          },
        ],
      },
      {
        type: "list",
        ordered: false,
        items: [
          [
            {
              text: "Register visitors in advance so security can let them in.",
            },
          ],
          [
            {
              text: "No parking on internal roads between 7:00 and 8:30: the school buses need the space.",
            },
          ],
          [
            {
              text: "Cars parked on the grass or in fire lanes are clamped.",
            },
          ],
        ],
      },
    ],
  },
  {
    id: "ga_using_the_camp_map",
    campId: "camp_alder",
    published: true,
    slug: "using-the-camp-map",
    title: "Using the camp map",
    category: "maps",
    summary: "How to read the camp map: blocks, gates, bin stores and assembly points.",
    updatedAt: "2026-02-14T06:00:00Z",
    showMapLink: true,
    blocks: [
      {
        type: "paragraph",
        spans: [
          {
            text: "Blocks run A to F from the main gate. Assembly points are marked with green squares. Bin stores are blue.",
          },
        ],
      },
      {
        type: "callout",
        tone: "info",
        spans: [
          {
            text: "The map has no house occupancy or resident names. Use the Directory to find neighbours.",
          },
        ],
      },
    ],
  },
  {
    id: "ga_nearby_services",
    campId: "camp_alder",
    published: true,
    slug: "nearby-services",
    title: "Nearby shops, clinics and schools",
    category: "local_resources",
    summary: "Supermarkets, pharmacies, hospitals and schools within 15 minutes.",
    updatedAt: "2026-09-25T06:00:00Z",
    blocks: [
      {
        type: "heading",
        level: 2,
        text: "Shopping",
      },
      {
        type: "list",
        ordered: false,
        items: [
          [
            {
              text: "Al Barsha Mall: 8 minutes by car",
            },
          ],
          [
            {
              text: "Carrefour Market, Umm Suqeim: 10 minutes",
            },
          ],
          [
            {
              text: "24-hour pharmacy on Al Khail Road: 5 minutes",
            },
          ],
        ],
      },
      {
        type: "heading",
        level: 2,
        text: "Healthcare",
      },
      {
        type: "list",
        ordered: false,
        items: [
          [
            {
              text: "Mediclinic Parkview Hospital: 12 minutes",
            },
          ],
          [
            {
              text: "The camp clinic in Block B for minor injuries",
            },
          ],
        ],
      },
      {
        type: "heading",
        level: 2,
        text: "Schools",
      },
      {
        type: "list",
        ordered: false,
        items: [
          [
            {
              text: "Greenfield International School (camp bus): 20 minutes",
            },
          ],
          [
            {
              text: "Several nurseries in Al Barsha South",
            },
          ],
        ],
      },
    ],
  },
  {
    id: "ga_community_garden_plots",
    campId: "camp_alder",
    published: true,
    slug: "community-garden-plots",
    title: "Community garden plots",
    category: "about",
    summary: "Raised beds by Block F for residents who want to grow their own.",
    updatedAt: "2026-11-20T06:00:00Z",
    blocks: [],
  },
  {
    id: "ga_crew_access_and_tool_store",
    campId: "camp_alder",
    published: true,
    slug: "crew-access-and-tool-store",
    title: "Crew access and tool store",
    category: "rules",
    summary: "Keys, sign-out sheets and safety gear for crew and staff.",
    updatedAt: "2026-08-08T06:00:00Z",
    revisedOn: "2026-08-08",
    audience: ["camp_admin", "coordinator", "maintenance_crew", "household_staff"],
    blocks: [
      {
        type: "paragraph",
        spans: [
          {
            text: "The tool store in the service yard is open to crew and staff from 6:30 to 18:00.",
          },
        ],
      },
      {
        type: "list",
        ordered: false,
        items: [
          [
            {
              text: "Sign out every power tool on the sheet by the door.",
            },
          ],
          [
            {
              text: "Wear gloves and goggles when using cutting tools.",
            },
          ],
          [
            {
              text: "Report damaged tools to the maintenance desk.",
            },
          ],
        ],
      },
    ],
  },
  {
    id: "ga_ramadan_hours_2027",
    campId: "camp_alder",
    published: false,
    slug: "ramadan-hours-2027",
    title: "Ramadan hours 2027",
    category: "about",
    summary: "Draft opening hours for Ramadan.",
    updatedAt: "2026-11-25T06:00:00Z",
    blocks: [
      {
        type: "paragraph",
        spans: [
          {
            text: "Draft: hours to be confirmed.",
          },
        ],
      },
    ],
  },
  {
    id: "gb_welcome_and_arrival",
    campId: "camp_birch",
    published: true,
    slug: "welcome-and-arrival",
    title: "Welcome and arrival",
    category: "about",
    summary: "Keys, the residents' lounge, Wi-Fi and getting around Birch Hollow.",
    updatedAt: "2026-09-10T08:00:00Z",
    blocks: [
      {
        type: "paragraph",
        spans: [
          {
            text: "Welcome to Birch Hollow. Collect your keys from the estate office on Hollow Lane between 9:00 and 17:00, Monday to Friday.",
          },
        ],
      },
      {
        type: "list",
        ordered: true,
        items: [
          [
            {
              text: "Bring photo ID and your tenancy agreement.",
            },
          ],
          [
            {
              text: "We'll set up your door fob and bike store access.",
            },
          ],
          [
            {
              text: "Your broadband router is already in the hallway cupboard. The password is on its label.",
            },
          ],
        ],
      },
      {
        type: "paragraph",
        spans: [
          {
            text: "The nearest Tube station is a 7-minute walk. Buses 63 and 363 stop at the estate gate.",
          },
        ],
      },
    ],
  },
  {
    id: "gb_facilities_hours",
    campId: "camp_birch",
    published: true,
    slug: "facilities-hours",
    title: "Facilities and opening hours",
    category: "about",
    summary: "The residents' lounge, gym, bike store and parcel room.",
    updatedAt: "2026-10-03T08:00:00Z",
    blocks: [
      {
        type: "list",
        ordered: false,
        items: [
          [
            {
              text: "Residents' lounge: 8:00 to 22:00",
            },
          ],
          [
            {
              text: "Gym: 6:00 to 22:00",
            },
          ],
          [
            {
              text: "Bike store: open 24 hours with your fob",
            },
          ],
          [
            {
              text: "Parcel room: 7:00 to 21:00",
            },
          ],
        ],
      },
    ],
  },
  {
    id: "gb_privacy_policy",
    campId: "camp_birch",
    published: true,
    slug: "privacy-policy",
    title: "Privacy policy",
    category: "policies",
    summary: "What the estate office keeps about you and your rights under UK GDPR.",
    updatedAt: "2026-07-01T08:00:00Z",
    revisedOn: "2026-07-01",
    revision: 2,
    blocks: [
      {
        type: "paragraph",
        spans: [
          {
            text: "Birch Hollow keeps your name, flat number, contact details and household members to run the estate.",
          },
        ],
      },
      {
        type: "paragraph",
        spans: [
          {
            text: "You can ask for a copy of your data, correct it or ask us to delete it. Under UK GDPR we answer within one month.",
          },
        ],
      },
      {
        type: "paragraph",
        spans: [
          {
            text: "Change what neighbours see in ",
          },
          {
            text: "Account",
            href: "/c/birch/account",
          },
          {
            text: ".",
          },
        ],
      },
    ],
  },
  {
    id: "gb_code_of_conduct",
    campId: "camp_birch",
    published: true,
    slug: "code-of-conduct",
    title: "Community code of conduct",
    category: "policies",
    summary: "Being a good neighbour at Birch Hollow.",
    updatedAt: "2026-04-12T08:00:00Z",
    revisedOn: "2026-04-12",
    revision: 1,
    blocks: [
      {
        type: "list",
        ordered: false,
        items: [
          [
            {
              text: "Be considerate of neighbours, especially in shared hallways and the lounge.",
            },
          ],
          [
            {
              text: "Keep online posts kind and relevant.",
            },
          ],
          [
            {
              text: "Report anything unsafe to the estate office.",
            },
          ],
        ],
      },
    ],
  },
  {
    id: "gb_pets",
    campId: "camp_birch",
    published: true,
    slug: "pets",
    title: "Pets policy",
    category: "policies",
    summary: "Small pets are welcome with the landlord's written consent.",
    updatedAt: "2026-03-02T08:00:00Z",
    revisedOn: "2026-03-01",
    revision: 1,
    blocks: [
      {
        type: "paragraph",
        spans: [
          {
            text: "Ask the estate office for written consent before a pet moves in. Dogs stay on a lead in the courtyard gardens.",
          },
        ],
      },
    ],
  },
  {
    id: "gb_estate_office_contacts",
    campId: "camp_birch",
    published: true,
    slug: "estate-office-contacts",
    title: "Estate office and services",
    category: "contacts",
    summary: "The estate office, the concierge and repairs.",
    updatedAt: "2026-09-01T08:00:00Z",
    blocks: [],
    contacts: [
      {
        id: "c_estate",
        name: "Estate office",
        role: "Keys, fobs and general questions",
        phone: "+44 20 7946 0321",
        email: "office@birch.example",
        hours: "Monday to Friday, 9:00 to 17:00",
      },
      {
        id: "c_concierge",
        name: "Concierge",
        role: "Parcels and visitors",
        phone: "+44 20 7946 0388",
        hours: "Every day, 7:00 to 21:00",
      },
    ],
  },
  {
    id: "gb_emergency_contacts",
    campId: "camp_birch",
    published: true,
    slug: "emergency-contacts",
    title: "Emergency contacts",
    category: "contacts",
    summary: "What to do in an emergency at Birch Hollow.",
    updatedAt: "2026-09-01T08:00:00Z",
    emergency: true,
    blocks: [
      {
        type: "paragraph",
        spans: [
          {
            text: "Birch Hollow hasn't added its own emergency contacts yet.",
          },
        ],
      },
    ],
  },
  {
    id: "gb_quiet_hours",
    campId: "camp_birch",
    published: true,
    slug: "quiet-hours",
    title: "Quiet hours",
    category: "rules",
    summary: "Quiet from 23:00 to 7:00 every day.",
    updatedAt: "2026-02-01T08:00:00Z",
    revisedOn: "2026-02-01",
    blocks: [
      {
        type: "paragraph",
        spans: [
          {
            text: "Keep noise down between ",
          },
          {
            text: "23:00 and 7:00",
            bold: true,
          },
          {
            text: ". Sound carries in the older blocks, so keep music low in the evening too.",
          },
        ],
      },
    ],
  },
  {
    id: "gb_waste_and_recycling",
    campId: "camp_birch",
    published: true,
    slug: "waste-and-recycling",
    title: "Waste and recycling",
    category: "rules",
    summary: "Bin store rules and collection days set by the council.",
    updatedAt: "2026-05-20T08:00:00Z",
    revisedOn: "2026-05-20",
    blocks: [
      {
        type: "paragraph",
        spans: [
          {
            text: "The council collects general waste on Tuesdays and recycling on Fridays.",
          },
        ],
      },
      {
        type: "list",
        ordered: false,
        items: [
          [
            {
              text: "Black bins: general waste",
            },
          ],
          [
            {
              text: "Green bins: mixed recycling, rinsed",
            },
          ],
          [
            {
              text: "Food caddies: emptied every Tuesday",
            },
          ],
        ],
      },
    ],
  },
  {
    id: "gb_visitors_and_parking",
    campId: "camp_birch",
    published: true,
    slug: "visitors-and-parking",
    title: "Visitors and parking",
    category: "rules",
    summary: "Visitor permits and the controlled parking zone.",
    updatedAt: "2026-06-11T08:00:00Z",
    revisedOn: "2026-06-11",
    blocks: [
      {
        type: "paragraph",
        spans: [
          {
            text: "Birch Hollow is in a controlled parking zone. Ask the concierge for a visitor permit, up to 10 days a month per flat.",
          },
        ],
      },
    ],
  },
  {
    id: "gb_pool_rules",
    campId: "camp_birch",
    published: true,
    slug: "pool-rules",
    title: "Pool rules",
    category: "rules",
    summary: "The indoor pool: booking, supervision and hygiene.",
    updatedAt: "2026-01-20T08:00:00Z",
    revisedOn: "2026-01-20",
    blocks: [
      {
        type: "list",
        ordered: false,
        items: [
          [
            {
              text: "Book a 45-minute slot in the lounge.",
            },
          ],
          [
            {
              text: "Under-16s must be with an adult.",
            },
          ],
          [
            {
              text: "Shower before you swim.",
            },
          ],
        ],
      },
    ],
  },
  {
    id: "gb_local_area",
    campId: "camp_birch",
    published: true,
    slug: "local-area",
    title: "Local area guide",
    category: "local_resources",
    summary: "GP surgery, pharmacy, supermarkets and parks nearby.",
    updatedAt: "2026-08-30T08:00:00Z",
    blocks: [
      {
        type: "list",
        ordered: false,
        items: [
          [
            {
              text: "Hollow Lane GP surgery: 5-minute walk",
            },
          ],
          [
            {
              text: "Pharmacy on the High Street",
            },
          ],
          [
            {
              text: "Sainsbury's Local opposite the estate gate",
            },
          ],
          [
            {
              text: "Birch Common for walks and the Saturday market",
            },
          ],
        ],
      },
    ],
  },
  // Connect AI demo (Elm Crossing, Premium): appended from demo-data/ai.ts.
  ...elmGuideArticles,
];
