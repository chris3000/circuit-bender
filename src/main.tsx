import { StrictMode } from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { ComponentRegistry } from './components/registry/ComponentRegistry';
import { resistorDefinition } from './components/definitions/Resistor';
import { capacitorDefinition } from './components/definitions/Capacitor';
import { cd40106Definition } from './components/definitions/CD40106';
import { lm741Definition } from './components/definitions/LM741';
import { potentiometerDefinition } from './components/definitions/Potentiometer';
import { powerSupplyDefinition } from './components/definitions/PowerSupply';
import { groundDefinition } from './components/definitions/Ground';
import { transistor2N3904Definition } from './components/definitions/Transistor2N3904';
import { diode1N914Definition } from './components/definitions/Diode1N914';
import { audioOutputJackDefinition } from './components/definitions/AudioOutputJack';
import { ledDefinition } from './components/definitions/LED';
import { switchDefinition } from './components/definitions/Switch';
import { junctionDefinition } from './components/definitions/Junction';
import { ne555Definition } from './components/definitions/NE555';
import { cd4093Definition } from './components/definitions/CD4093';
import { cd4040Definition } from './components/definitions/CD4040';
import { cd4017Definition } from './components/definitions/CD4017';
import { lm386Definition } from './components/definitions/LM386';
import { ldrDefinition } from './components/definitions/LightDependentResistor';
import { speakerDefinition } from './components/definitions/Speaker';
import { pushButtonDefinition } from './components/definitions/PushButton';
import { bodyContactDefinition } from './components/definitions/BodyContact';
import { audioInputDefinition } from './components/definitions/AudioInput';
import { keyboardDefinition } from './components/definitions/Keyboard';
import { cd4049Definition } from './components/definitions/CD4049';
import { cd4013Definition } from './components/definitions/CD4013';
import { lm324Definition } from './components/definitions/LM324';
import { tl072Definition } from './components/definitions/TL072';
import { lm13700Definition } from './components/definitions/LM13700';
import { switchSpdtDefinition } from './components/definitions/SwitchSPDT';
import { optoCouplerDefinition } from './components/definitions/OptoCoupler';
import { piezoDefinition } from './components/definitions/Piezo';
import { diode1N4004Definition } from './components/definitions/Diode1N4004';
import { jfet2N5457Definition } from './components/definitions/JFET2N5457';
import { portDefinition } from './components/definitions/Port';
import { adoptSubcircuits, loadLibrary } from './subcircuits/library';
import { builtInComponents } from './examples/components';
import { transistor2N3906Definition } from './components/definitions/Transistor2N3906';
import 'reactflow/dist/style.css';
import './styles/globals.css';

// Initialize component registry
const registry = ComponentRegistry.getInstance();
registry.register(resistorDefinition);
registry.register(capacitorDefinition);
registry.register(cd40106Definition);
registry.register(lm741Definition);
registry.register(potentiometerDefinition);
registry.register(powerSupplyDefinition);
registry.register(groundDefinition);
registry.register(transistor2N3904Definition);
registry.register(diode1N914Definition);
registry.register(audioOutputJackDefinition);
registry.register(ledDefinition);
registry.register(switchDefinition);
registry.register(junctionDefinition);
registry.register(ne555Definition);
registry.register(cd4093Definition);
registry.register(cd4040Definition);
registry.register(cd4017Definition);
registry.register(lm386Definition);
registry.register(ldrDefinition);
registry.register(speakerDefinition);
registry.register(pushButtonDefinition);
registry.register(bodyContactDefinition);
registry.register(audioInputDefinition);
registry.register(keyboardDefinition);
registry.register(cd4049Definition);
registry.register(cd4013Definition);
registry.register(lm324Definition);
registry.register(tl072Definition);
registry.register(lm13700Definition);
registry.register(switchSpdtDefinition);
registry.register(optoCouplerDefinition);
registry.register(piezoDefinition);
registry.register(diode1N4004Definition);
registry.register(jfet2N5457Definition);
registry.register(transistor2N3906Definition);
registry.register(portDefinition);
// The components the player has made, each registered as a part of its own,
// and those that come with the app (once: a copy already there is kept)
loadLibrary();
adoptSubcircuits(builtInComponents());

ReactDOM.createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
