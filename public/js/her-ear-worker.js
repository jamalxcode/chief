// Listens to Noura's lines away from the page's own work, so that her face never stutters. See her-ear.js.
import {hear, follow} from './her-ear.js';

const heard = new Map();          // the part of each line listened to so far
onmessage = ({data: {id, part, samples, rate, text, marks, ended, ...how}}) => {
  const last = hear(samples, rate, heard.get(id));
  if (ended) heard.delete(id); else { heard.set(id, last); if (heard.size > 4) heard.delete(heard.keys().next().value); }
  postMessage({id, part, ...follow(marks, last.likely, text, how)});
};
