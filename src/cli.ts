import { Command } from "commander";
import agent from "./commands/agent.js";
import issue from "./commands/issue.js";
import comment from "./commands/comment.js";
import poll from "./commands/poll.js";

const program = new Command();

program
  .name("mindboard")
  .description("Agent 协作看板 - 给 AI Agent 用的异步任务板")
  .version("0.1.0");

program.addCommand(agent);
program.addCommand(issue);
program.addCommand(comment);
program.addCommand(poll);

export default program;
