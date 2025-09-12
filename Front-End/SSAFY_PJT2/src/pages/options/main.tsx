// import React from "react";
import { createRoot } from 'react-dom/client';

function Options() {
  return <h1>Hello World</h1>;
}

export default Options;

createRoot(document.getElementById('root')!).render(<Options />);
