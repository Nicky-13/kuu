import { Redirect } from 'expo-router';

export default function WorkerIndex() {
  return <Redirect href="/(worker)/job-feed" />;
}
