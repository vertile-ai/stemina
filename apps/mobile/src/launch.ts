// The link that started the app, handed out once. In its own module (like query.ts) so Fast Refresh of the root layout
// cannot open it a second time and pull the learner out of a match or lesson.
import * as Linking from 'expo-linking';

let link: string | null | undefined;

export async function takeLaunchLink(): Promise<Linking.ParsedURL | null> {
  if (link === undefined) link = await Linking.getInitialURL();
  const url = link;
  link = null;
  return url ? Linking.parse(url) : null;
}
