'use strict';

/**
 * BM25 search engine for skill files.
 *
 * BM25 parameters (Okapi BM25):
 *   k1 = 1.5  — term frequency saturation (higher = more weight on rare terms)
 *   b  = 0.75 — length normalisation (1.0 = full normalisation)
 */

const K1 = 1.5;
const B  = 0.75;

/**
 * Tokenise text into lowercase terms, stripping punctuation.
 * @param {string} text
 * @returns {string[]}
 */
function tokenise(text) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s_-]/g, ' ')
    .split(/\s+/)
    .filter(t => t.length > 1);
}

/**
 * Build a BM25 index from an array of documents.
 *
 * @param {Array<{ id: string, text: string }>} docs
 * @returns {object} index
 */
function buildIndex(docs) {
  const termFreqs = [];   // per-doc term frequency maps
  const docLengths = [];  // token count per doc
  const df = new Map();   // document frequency per term
  let totalLength = 0;

  for (const doc of docs) {
    const tokens = tokenise(doc.text);
    const tf = new Map();
    for (const t of tokens) {
      tf.set(t, (tf.get(t) || 0) + 1);
    }
    termFreqs.push(tf);
    docLengths.push(tokens.length);
    totalLength += tokens.length;

    // document frequency
    for (const t of tf.keys()) {
      df.set(t, (df.get(t) || 0) + 1);
    }
  }

  const avgDL = totalLength / (docs.length || 1);

  return { docs, termFreqs, docLengths, df, avgDL };
}

/**
 * Score all documents against a query using BM25.
 *
 * @param {object}   index  - built by buildIndex
 * @param {string}   query
 * @param {number}   topK   - max results
 * @returns {Array<{ id: string, score: number, rank: number }>}
 */
function search(index, query, topK = 5) {
  const { docs, termFreqs, docLengths, df, avgDL } = index;
  const N = docs.length;
  const queryTerms = tokenise(query);

  const scores = docs.map((doc, i) => {
    let score = 0;
    const tf = termFreqs[i];
    const dl = docLengths[i];

    for (const term of queryTerms) {
      const freq = tf.get(term) || 0;
      if (freq === 0) continue;

      const docFreq = df.get(term) || 0;
      const idf = Math.log((N - docFreq + 0.5) / (docFreq + 0.5) + 1);
      const tfNorm = (freq * (K1 + 1)) / (freq + K1 * (1 - B + B * (dl / avgDL)));

      score += idf * tfNorm;
    }

    return { id: doc.id, score };
  });

  return scores
    .filter(s => s.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, topK)
    .map((s, i) => ({ ...s, rank: i + 1 }));
}

module.exports = { buildIndex, search, tokenise };
