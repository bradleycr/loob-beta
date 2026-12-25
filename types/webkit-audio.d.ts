// Safari still exposes the prefixed AudioContext constructor; ImmersiveAudioRecorder
// falls back to it. Previously declared inside components/AudioRecorder.tsx.
interface Window {
  webkitAudioContext: typeof AudioContext;
}
