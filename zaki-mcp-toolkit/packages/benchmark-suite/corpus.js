'use strict';

/**
 * Realistic tool corpus generator.
 *
 * Generates tool definitions that mirror real-world MCP ecosystems:
 * browser automation, file ops, data, communication, dev tools, AI, etc.
 *
 * Each tool has: name, description, category, tags, examples
 * — all the fields a real tool registration would include.
 */

const TOOL_TEMPLATES = [
  // Browser / capture
  { name: 'take_screenshot',      category: 'capture', desc: 'Capture a screenshot of the current browser viewport or full page.',      tags: ['screenshot','capture','image','browser'],        examples: ['take a screenshot','screenshot the page','capture viewport'] },
  { name: 'record_screen',        category: 'capture', desc: 'Record the screen as a video file for a specified duration.',              tags: ['record','video','screen','capture'],             examples: ['record my screen','start screen recording'] },
  { name: 'capture_element',      category: 'capture', desc: 'Capture a specific DOM element as an image using a CSS selector.',        tags: ['screenshot','element','dom','selector'],         examples: ['capture the header element','screenshot the modal'] },
  { name: 'scroll_page',          category: 'web',     desc: 'Scroll the browser page to a position or element.',                       tags: ['scroll','browser','page','navigation'],          examples: ['scroll to the bottom','scroll to element'] },
  { name: 'click_element',        category: 'web',     desc: 'Click a DOM element identified by selector, text, or coordinates.',      tags: ['click','browser','interaction','dom'],           examples: ['click the submit button','click element with text Login'] },
  { name: 'fill_form',            category: 'web',     desc: 'Fill in form fields on a web page with provided values.',                 tags: ['form','fill','input','browser','automation'],    examples: ['fill the login form','enter data into form fields'] },
  { name: 'navigate_url',         category: 'web',     desc: 'Navigate the browser to a specified URL.',                                tags: ['navigate','url','browser','open'],               examples: ['go to google.com','navigate to the homepage'] },
  { name: 'extract_text',         category: 'web',     desc: 'Extract visible text content from a web page or element.',               tags: ['extract','text','scrape','browser','content'],   examples: ['extract text from the page','get the article content'] },
  { name: 'get_page_html',        category: 'web',     desc: 'Get the full HTML source of the current browser page.',                  tags: ['html','source','browser','dom'],                 examples: ['get the HTML','fetch page source'] },
  { name: 'search_web',           category: 'web',     desc: 'Search the web using a search engine and return results.',               tags: ['search','google','web','results','query'],       examples: ['search the web for AI news','google something'] },

  // File operations
  { name: 'read_file',            category: 'file',    desc: 'Read the contents of a file from the filesystem.',                       tags: ['read','file','filesystem','content'],            examples: ['read the config file','open and read a file'] },
  { name: 'write_file',           category: 'file',    desc: 'Write content to a file, creating it if it does not exist.',            tags: ['write','file','save','create'],                  examples: ['write to a file','save content to file'] },
  { name: 'append_file',          category: 'file',    desc: 'Append content to the end of an existing file.',                        tags: ['append','file','add','write'],                   examples: ['append to log file','add line to file'] },
  { name: 'delete_file',          category: 'file',    desc: 'Delete a file or directory from the filesystem.',                       tags: ['delete','remove','file','filesystem'],           examples: ['delete the temp file','remove old logs'] },
  { name: 'list_directory',       category: 'file',    desc: 'List files and directories at a given path.',                           tags: ['list','directory','files','ls'],                 examples: ['list files in folder','show directory contents'] },
  { name: 'copy_file',            category: 'file',    desc: 'Copy a file or directory to a new location.',                           tags: ['copy','file','duplicate','backup'],              examples: ['copy the file','duplicate config'] },
  { name: 'move_file',            category: 'file',    desc: 'Move or rename a file or directory.',                                   tags: ['move','rename','file','filesystem'],             examples: ['rename the file','move file to folder'] },
  { name: 'search_files',         category: 'file',    desc: 'Search for files matching a glob pattern recursively.',                  tags: ['search','find','glob','files','pattern'],        examples: ['find all JS files','search for config files'] },
  { name: 'read_pdf',             category: 'file',    desc: 'Extract text content from a PDF file.',                                 tags: ['pdf','read','extract','document'],               examples: ['read the PDF','extract text from PDF'] },
  { name: 'compress_files',       category: 'file',    desc: 'Compress files or directories into a zip or tar archive.',              tags: ['zip','compress','archive','tar'],                examples: ['zip the folder','compress files'] },

  // Data
  { name: 'query_database',       category: 'data',    desc: 'Execute a SQL query against a connected database.',                      tags: ['sql','database','query','db'],                   examples: ['query the database','run SQL'] },
  { name: 'read_csv',             category: 'data',    desc: 'Read and parse a CSV file into structured data.',                       tags: ['csv','read','parse','data','spreadsheet'],       examples: ['read the CSV file','parse CSV data'] },
  { name: 'write_csv',            category: 'data',    desc: 'Write structured data to a CSV file.',                                  tags: ['csv','write','export','data'],                   examples: ['export data to CSV','write CSV file'] },
  { name: 'read_json',            category: 'data',    desc: 'Read and parse a JSON file.',                                           tags: ['json','read','parse','data'],                    examples: ['read the JSON file','parse JSON'] },
  { name: 'transform_data',       category: 'data',    desc: 'Apply transformations to structured data using a pipeline.',            tags: ['transform','map','filter','data','pipeline'],    examples: ['transform the data','filter and map records'] },
  { name: 'aggregate_data',       category: 'data',    desc: 'Aggregate data by grouping and applying statistical functions.',        tags: ['aggregate','group','sum','count','statistics'],  examples: ['aggregate sales by region','group and sum data'] },
  { name: 'validate_schema',      category: 'data',    desc: 'Validate data against a JSON Schema or Zod schema definition.',        tags: ['validate','schema','json','zod'],                examples: ['validate the data schema','check schema compliance'] },
  { name: 'fetch_api',            category: 'data',    desc: 'Make an HTTP request to an external API and return the response.',     tags: ['http','api','fetch','request','rest'],           examples: ['call the API','fetch data from endpoint'] },
  { name: 'cache_data',           category: 'data',    desc: 'Store data in a temporary cache with a TTL expiry.',                   tags: ['cache','store','ttl','memory'],                  examples: ['cache the result','store data temporarily'] },
  { name: 'diff_data',            category: 'data',    desc: 'Compare two datasets and return the differences.',                     tags: ['diff','compare','delta','changes'],              examples: ['diff these two objects','compare datasets'] },

  // Dev tools
  { name: 'run_terminal',         category: 'dev',     desc: 'Execute a shell command in the terminal and return output.',            tags: ['shell','terminal','command','execute','bash'],   examples: ['run a shell command','execute in terminal'] },
  { name: 'run_python',           category: 'dev',     desc: 'Execute Python code and return the result.',                           tags: ['python','execute','code','run'],                 examples: ['run Python code','execute python script'] },
  { name: 'run_javascript',       category: 'dev',     desc: 'Execute JavaScript code in a sandboxed Node.js environment.',         tags: ['javascript','nodejs','execute','code'],          examples: ['run JavaScript','execute JS code'] },
  { name: 'git_status',           category: 'dev',     desc: 'Get the current git status of a repository.',                         tags: ['git','status','vcs','repository'],               examples: ['check git status','what changed in git'] },
  { name: 'git_commit',           category: 'dev',     desc: 'Stage and commit changes to a git repository.',                       tags: ['git','commit','vcs','save'],                     examples: ['commit the changes','git commit with message'] },
  { name: 'git_diff',             category: 'dev',     desc: 'Show the diff of uncommitted changes in a repository.',               tags: ['git','diff','changes','patch'],                  examples: ['show git diff','what did I change'] },
  { name: 'install_package',      category: 'dev',     desc: 'Install an npm or pip package in the current project.',               tags: ['npm','pip','install','package','dependency'],    examples: ['install the package','npm install lodash'] },
  { name: 'lint_code',            category: 'dev',     desc: 'Run a linter on source code and return issues found.',                 tags: ['lint','eslint','code quality','errors'],         examples: ['lint the code','check for linting errors'] },
  { name: 'format_code',          category: 'dev',     desc: 'Format source code using Prettier or Black.',                         tags: ['format','prettier','black','code style'],        examples: ['format the code','run prettier'] },
  { name: 'run_tests',            category: 'dev',     desc: 'Execute the test suite and return pass/fail results.',                 tags: ['test','jest','pytest','unit test','run'],        examples: ['run the tests','execute test suite'] },

  // Communication
  { name: 'send_email',           category: 'comm',    desc: 'Send an email via SMTP or a connected email provider.',               tags: ['email','send','smtp','message'],                 examples: ['send an email','email the team'] },
  { name: 'send_slack_message',   category: 'comm',    desc: 'Send a message to a Slack channel or user.',                         tags: ['slack','message','send','notify'],               examples: ['send a Slack message','notify the channel'] },
  { name: 'create_calendar_event',category: 'comm',    desc: 'Create a calendar event with attendees and meeting details.',        tags: ['calendar','event','meeting','schedule'],         examples: ['create a calendar event','schedule a meeting'] },
  { name: 'send_webhook',         category: 'comm',    desc: 'Send a POST request to a webhook URL with a payload.',               tags: ['webhook','notify','http','integration'],         examples: ['trigger the webhook','send webhook notification'] },
  { name: 'read_emails',          category: 'comm',    desc: 'Read recent emails from a connected inbox.',                         tags: ['email','read','inbox','messages'],               examples: ['read my emails','check inbox'] },

  // AI tools
  { name: 'generate_image',       category: 'ai',      desc: 'Generate an image from a text prompt using a diffusion model.',      tags: ['image','generate','dalle','stable diffusion'],   examples: ['generate an image','create image from prompt'] },
  { name: 'transcribe_audio',     category: 'ai',      desc: 'Transcribe audio or video to text using speech recognition.',        tags: ['transcribe','audio','speech','whisper'],         examples: ['transcribe the audio','convert speech to text'] },
  { name: 'embed_text',           category: 'ai',      desc: 'Generate vector embeddings for text using an embedding model.',     tags: ['embed','vector','embedding','semantic'],         examples: ['embed this text','generate embeddings'] },
  { name: 'classify_text',        category: 'ai',      desc: 'Classify text into predefined categories using an AI model.',       tags: ['classify','categorise','label','ai'],            examples: ['classify the text','categorise this content'] },
  { name: 'summarise_document',   category: 'ai',      desc: 'Generate a concise summary of a long document.',                    tags: ['summarise','summary','document','condense'],     examples: ['summarise the document','give me a summary'] },
];

/**
 * Generate a corpus of N tools by cycling through templates and adding
 * numeric suffixes to avoid name collisions. Templates are realistic
 * (not random) so search accuracy tests are meaningful.
 *
 * @param {number} n  - number of tools to generate
 * @returns {object[]}
 */
function generateCorpus(n) {
  const tools = [];
  for (let i = 0; i < n; i++) {
    const tpl = TOOL_TEMPLATES[i % TOOL_TEMPLATES.length];
    const suffix = Math.floor(i / TOOL_TEMPLATES.length);
    const name = suffix === 0 ? tpl.name : `${tpl.name}_v${suffix + 1}`;

    tools.push({
      name,
      description: tpl.desc + (suffix > 0 ? ` (variant ${suffix + 1})` : ''),
      category: tpl.category,
      tags: [...tpl.tags],
      examples: [...tpl.examples],
      searchText: [name, tpl.desc, tpl.tags.join(' '), tpl.examples.join(' ')].join(' '),
    });
  }
  return tools;
}

/**
 * Ground-truth query set: each entry is { query, expectedTool }
 * These are the queries used for accuracy benchmarking.
 */
const GROUND_TRUTH_QUERIES = [
  { query: 'take a screenshot of the page',      expectedTool: 'take_screenshot' },
  { query: 'capture the browser viewport',        expectedTool: 'take_screenshot' },
  { query: 'read a file from disk',               expectedTool: 'read_file' },
  { query: 'open and read config.json',           expectedTool: 'read_file' },
  { query: 'write content to a file',             expectedTool: 'write_file' },
  { query: 'save output to a file',               expectedTool: 'write_file' },
  { query: 'run a shell command',                 expectedTool: 'run_terminal' },
  { query: 'execute bash in the terminal',        expectedTool: 'run_terminal' },
  { query: 'search for files matching a pattern', expectedTool: 'search_files' },
  { query: 'find all JavaScript files',           expectedTool: 'search_files' },
  { query: 'run the test suite',                  expectedTool: 'run_tests' },
  { query: 'execute unit tests',                  expectedTool: 'run_tests' },
  { query: 'send a Slack notification',           expectedTool: 'send_slack_message' },
  { query: 'message the team on Slack',           expectedTool: 'send_slack_message' },
  { query: 'query the database with SQL',         expectedTool: 'query_database' },
  { query: 'run a SQL select statement',          expectedTool: 'query_database' },
  { query: 'navigate the browser to a URL',       expectedTool: 'navigate_url' },
  { query: 'go to a web page',                    expectedTool: 'navigate_url' },
  { query: 'click the submit button',             expectedTool: 'click_element' },
  { query: 'interact with a DOM element',         expectedTool: 'click_element' },
  { query: 'extract text from the webpage',       expectedTool: 'extract_text' },
  { query: 'scrape visible content',              expectedTool: 'extract_text' },
  { query: 'commit changes to git',               expectedTool: 'git_commit' },
  { query: 'stage and save git changes',          expectedTool: 'git_commit' },
  { query: 'generate an image from a prompt',     expectedTool: 'generate_image' },
  { query: 'create an image with AI',             expectedTool: 'generate_image' },
  { query: 'transcribe audio to text',            expectedTool: 'transcribe_audio' },
  { query: 'convert speech to text',              expectedTool: 'transcribe_audio' },
  { query: 'send an email',                       expectedTool: 'send_email' },
  { query: 'email a message to someone',          expectedTool: 'send_email' },
];

module.exports = { generateCorpus, GROUND_TRUTH_QUERIES, TOOL_TEMPLATES };
