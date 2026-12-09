import './styles/journal.css';
import { mountJournalApp } from './ui/app';

const root = document.getElementById('app');

if (root) {
  mountJournalApp(root);
}
