import type { Interest } from "@/lib/api/domains/interests/types";

// 24 interests per camp; Birch has the same catalog.
export const interestCatalog: Interest[] = [
  { id: "int_running", label: "Running", category: "Sports and fitness" },
  { id: "int_football", label: "Football", category: "Sports and fitness" },
  { id: "int_padel", label: "Padel", category: "Sports and fitness" },
  { id: "int_swimming", label: "Swimming", category: "Sports and fitness" },
  { id: "int_yoga", label: "Yoga", category: "Sports and fitness" },
  { id: "int_cycling", label: "Cycling", category: "Sports and fitness" },
  { id: "int_playdates", label: "Playdates", category: "Family and children" },
  { id: "int_homework_club", label: "Homework club", category: "Family and children" },
  { id: "int_school_runs", label: "School runs", category: "Family and children" },
  { id: "int_parenting_talks", label: "Parenting talks", category: "Family and children" },
  { id: "int_book_club", label: "Book club", category: "Arts and culture" },
  { id: "int_photography", label: "Photography", category: "Arts and culture" },
  { id: "int_painting", label: "Painting", category: "Arts and culture" },
  { id: "int_music", label: "Music", category: "Arts and culture" },
  { id: "int_film_nights", label: "Film nights", category: "Arts and culture" },
  { id: "int_cooking", label: "Cooking", category: "Food" },
  { id: "int_baking", label: "Baking", category: "Food" },
  { id: "int_community_dinners", label: "Community dinners", category: "Food" },
  { id: "int_gardening", label: "Gardening", category: "Outdoors" },
  { id: "int_desert_trips", label: "Desert trips", category: "Outdoors" },
  { id: "int_birdwatching", label: "Birdwatching", category: "Outdoors" },
  { id: "int_languages", label: "Languages", category: "Learning and volunteering" },
  { id: "int_volunteering", label: "Volunteering", category: "Learning and volunteering" },
  { id: "int_tech_help", label: "Tech help", category: "Learning and volunteering" },
];

export const seededSelections: Record<string, string[]> = {
  u_noor: ["int_running", "int_book_club", "int_playdates", "int_gardening", "int_cooking"],
  u_daniel: ["int_football", "int_padel", "int_tech_help"],
  u_priya: ["int_yoga", "int_painting", "int_languages"],
};
