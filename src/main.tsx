import {render} from 'preact';
import {App} from './App';
import './style.css';
const app = document.getElementById('app')!; app.textContent = '';
render(<App />, app);
