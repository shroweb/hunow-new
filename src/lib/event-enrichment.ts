import type { EventItem } from "@/types";

export function getEventVisitorGuide(event: EventItem) {
  const loc = (event.locationName || "").toLowerCase();
  const addr = (event.address || "").toLowerCase();

  let transit = "";
  let parking = "";

  if (loc.includes("trinity") || addr.includes("lowgate") || loc.includes("old town")) {
    transit = "Located in Hull Old Town next to Hull Minster. 8 minutes walk from Hull Paragon Interchange via Whitefriargate.";
    parking = "King William House multi-storey (Market Place), Lowgate on-street bays, and Zebedee's Yard.";
  } else if (loc.includes("connexin") || loc.includes("myton")) {
    transit = "Just 5 minutes walk from Hull Paragon Interchange via Ferensway. Excellent city centre pedestrian access.";
    parking = "Adjacent multi-storey parking at Princes Quay (HU1 2NL) or Osborne Street surface car park.";
  } else if (loc.includes("city hall")) {
    transit = "On Queen Victoria Square, about a 5 minute walk from Hull Paragon Interchange.";
    parking = "The nearest city centre car parks include Princes Quay and Osborne Street.";
  } else if (loc.includes("new theatre")) {
    transit = "On Kingston Square, about a 10 minute walk from Hull Paragon Interchange.";
    parking = "Use a city centre car park and allow time to walk to Kingston Square.";
  } else if (loc.includes("mkm") || loc.includes("stadium") || loc.includes("walton")) {
    transit = "Direct matchday bus services operate from Hull Paragon Interchange to Anlaby Road / West Park.";
    parking = "Official matchday parking at Walton Street car park (HU3 6JR) or the Priory Park & Ride.";
  } else if (loc.includes("east park") || addr.includes("holderness")) {
    transit = "Frequent bus services run from Hull Paragon Interchange along Holderness Road directly to East Park gates.";
    parking = "Free visitor parking available inside East Park via the main Holderness Road entrance.";
  } else if (loc.includes("humber bridge") || addr.includes("hessle")) {
    transit = "Bus routes 66 and 153 connect Hull Interchange to Hessle square, a short walk to the Country Park.";
    parking = "Dedicated visitor car park off Ferriby Road (Humber Bridge Country Park) and Hessle Foreshore.";
  } else if (loc.includes("peter pan")) {
    transit = "Bus route 57 from Hull Interchange stops directly outside Pickering Road near Costello Stadium.";
    parking = "On-site car parking available near the Pickering Road / Costello Stadium entrance.";
  }

  if (!transit) return null;
  return { transit, parking };
}
