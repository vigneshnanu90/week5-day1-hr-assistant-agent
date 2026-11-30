# AutoGen HR Assistant Agent

Week 5, Day 1 assignment (Social Eagle): a first [AutoGen](https://github.com/microsoft/autogen) agent. An `AssistantAgent` with the system message `You are an HR assistant.` writes a 5-line job description for a Junior Python Developer and prints the reply in the terminal.

## Requirements

- Python 3.10 or later (tested on 3.13)
- An OpenAI API key

## Setup

1. Create and activate a virtual environment.

   ```bash
   python -m venv venv

   # Windows (PowerShell)
   venv\Scripts\Activate.ps1

   # Windows (Command Prompt)
   venv\Scripts\activate.bat

   # macOS / Linux
   source venv/bin/activate
   ```

2. Install the packages.

   ```bash
   pip install -U "autogen-agentchat" "autogen-ext[openai]" python-dotenv
   ```

3. Create a `.env` file in the project folder with your API key.

   ```
   OPENAI_API_KEY=your-key
   ```

   `.env` is listed in `.gitignore`, so the key is not committed. Setting `OPENAI_API_KEY` as an environment variable works too.

## Run

```bash
python hr_agent.py
```

## Sample output

```
---------- TextMessage (hr_assistant) ----------
Junior Python Developer
1. Write and maintain Python services alongside a senior engineer.
2. Collaborate with the team to design and implement new features.
3. Troubleshoot and debug existing applications to improve performance.
4. Participate in code reviews to ensure quality and best practices.
5. Stay updated with the latest Python developments and technologies.
```

The wording of lines 2 to 5 can differ between runs.

## How it works

| Part | Role |
|---|---|
| `load_dotenv()` | Loads `OPENAI_API_KEY` from `.env` into the environment |
| `OpenAIChatCompletionClient` | Connects to `gpt-4o-mini`, with `temperature=0` for more consistent replies |
| `AssistantAgent` | The agent, named `hr_assistant` |
| `TASK` | Spells out what "5 lines" means: a title followed by five numbered lines |
| `reply_only()` | Hides the echoed task and trims extra whitespace from the reply |
| `Console` | Prints the streamed reply |
| `asyncio.run(main())` | Runs the async code, since AutoGen is built on `asyncio` |
| `model_client.close()` | Closes the client when the run ends, even if it fails |

## Try it

Change `system_message` to a recruiter or a lawyer and run the script again to see how the same request is answered differently. Restore `You are an HR assistant.` afterwards, as the assignment requires that exact text.

## Project structure

```
.
├── hr_agent.py   # The agent
├── README.md
├── .gitignore
└── .env          # Your API key (create this; not committed)
```
